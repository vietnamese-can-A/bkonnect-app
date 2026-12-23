const { Buffer } = require('node:buffer');
const { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { transaction } = require('./transaction');
const { requireThat, fields, text } = require('./validation');

const derive = promisify(scrypt);
const minute = 60_000;
const day = 1440 * minute;
const codePurposes = { verify: 'EMAIL_VERIFY', reset: 'PASSWORD_RESET' };
const digest = value => createHash('sha256').update(value).digest('hex');
// Six digits repeat between users, so the stored hash also covers the user and purpose.
const codeDigest = (userId, purpose, code) => digest(purpose + ':' + userId + ':' + code);
const token = () => randomBytes(32).toString('base64url');
const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

function emailOf(input) {
  const email = text(input, 'email').toLowerCase();
  requireThat(/^[a-z0-9][a-z0-9._+-]{0,63}@hcmut\.edu\.vn$/.test(email), 400, 'Cần email @hcmut.edu.vn.');
  return email;
}

function checkPassword(value) {
  requireThat(typeof value === 'string' && value.length >= 8 && value.length <= 128 && value.trim(),
    400, 'Mật khẩu BKonnect cần từ 8 đến 128 ký tự.');
}

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  checkPassword(password);
  const key = await derive(password, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 });
  return salt + ':' + key.toString('hex');
}

function profile(user) {
  return { id: user.id, fullName: user.full_name, studentId: user.student_id, email: user.email,
    verified: user.email_verified, role: user.role };
}

function codeEmail({ purpose, code }) {
  const subject = purpose === 'verify' ? 'Xác minh email BKonnect' : 'Đặt lại mật khẩu BKonnect';
  return { subject, text: subject + '\n\nMã dùng một lần của bạn là ' + code +
    '\n\nMã có hiệu lực 15 phút. Không chia sẻ mã. Nếu không yêu cầu, hãy bỏ qua email này.' };
}

function createGmailSender(user, appPassword, createTransport) {
  // Google shows the app password in groups of four, so accept it pasted with spaces.
  const pass = appPassword?.replace(/\s/g, '');
  if (!/^[^\s@]+@[^\s@]+$/.test(user || '') || pass?.length !== 16) {
    throw new Error('Gmail cần GMAIL_USER là địa chỉ Gmail đầy đủ và GMAIL_APP_PASSWORD là mật khẩu ứng dụng 16 ký tự.');
  }
  // The app gives up after 15 seconds, so fail well before the library defaults of minutes.
  const transport = createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass },
    dnsTimeout: 5000, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000,
  });
  return async ({ email, code, purpose }) => {
    try {
      await transport.sendMail({ from: { name: 'BKonnect', address: user }, to: email, ...codeEmail({ purpose, code }) });
    } catch (err) {
      // Log the error code only: the full error can contain the address and the server's reply.
      console.error(err.code === 'EAUTH'
        ? 'Gmail từ chối đăng nhập. Kiểm tra GMAIL_USER và GMAIL_APP_PASSWORD trong backend/.env.'
        : 'Gmail không gửi được thư. Mã lỗi: ' + (err.code || err.name));
      throw err;
    }
  };
}

// No delivery destination is accepted from the client. Codes never appear in HTTP responses.
function createCodeSender(env = process.env, sendRequest = fetch,
  createTransport = options => require('nodemailer').createTransport(options)) {
  const { MAIL_WEBHOOK_URL: url, MAIL_WEBHOOK_TOKEN: key } = env;
  const { RESEND_API_KEY: apiKey, MAIL_FROM: from } = env;
  const { GMAIL_USER: gmailUser, GMAIL_APP_PASSWORD: gmailPassword } = env;
  if (gmailUser || gmailPassword) {
    if (apiKey || from || url || key) throw new Error('Chỉ cấu hình một dịch vụ gửi thư: Gmail, Resend hoặc webhook.');
    return createGmailSender(gmailUser, gmailPassword, createTransport);
  }
  if (apiKey || from) {
    if (!apiKey || !from || url || key) {
      throw new Error('Cấu hình một dịch vụ gửi thư. Resend cần RESEND_API_KEY và MAIL_FROM.');
    }
    return async ({ email, code, purpose }) => {
      const response = await sendRequest('https://api.resend.com/emails', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [email], ...codeEmail({ purpose, code }) }),
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error('Mail delivery failed');
    };
  }
  if (!url && !key && env.NODE_ENV !== 'production') {
    return ({ email, purpose, code }) => console.log('[local mail]', email, purpose, code);
  }
  if (!url && !key) return undefined;
  if (!key || !url || new URL(url).protocol !== 'https:') {
    throw new Error('Cần cả MAIL_WEBHOOK_URL (HTTPS) và MAIL_WEBHOOK_TOKEN.');
  }
  return async payload => {
    const response = await sendRequest(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error('Mail webhook failed');
  };
}

// One-process limit for the coursework deployment. Also cap the number of tracked keys.
function rateLimiter() {
  const buckets = new Map();
  return (key, limit) => {
    const now = Date.now();
    for (const [id, entry] of buckets) {
      if (entry.expires > now) break;
      buckets.delete(id);
    }
    const bucket = buckets.get(key) || { count: 0, expires: now + 15 * minute };
    requireThat(bucket.count < limit && (bucket.count || buckets.size < 10000),
      429, 'Quá nhiều yêu cầu. Hãy thử lại sau.');
    bucket.count++;
    buckets.set(key, bucket);
  };
}

function installAuth(api, db, { requireVerifiedEmail = false, onCode } = {}) {
  const limit = rateLimiter();
  const one = async (client, sql, params) => (await client.query(sql, params)).rows[0];
  const findEmail = (client, email) => one(client, 'SELECT * FROM users WHERE lower(email) = $1', [email]);
  // Creating a session locks the user first, so a password reset revokes every session.
  const lockUser = (client, id) => one(client, 'SELECT * FROM users WHERE id = $1 FOR UPDATE', [id]);

  async function session(client, user, refreshUntil) {
    const accessToken = token();
    const refreshToken = token();
    await client.query('DELETE FROM auth_tokens WHERE user_id = $1 AND expires_at <= now()', [user.id]);
    await client.query(`INSERT INTO auth_tokens (token_hash, user_id, purpose, session_id, expires_at) VALUES
      ($1, $3, 'ACCESS', $4, least(now() + interval '15 minutes', $5::timestamptz)),
      ($2, $3, 'REFRESH', $4, $5)`,
      [digest(accessToken), digest(refreshToken), user.id, randomUUID(), refreshUntil]);
    return { user: sessionProfile(user), accessToken, refreshToken };
  }

  function sessionProfile(user) {
    return { ...profile(user), requiresVerification: requireVerifiedEmail && !user.email_verified };
  }

  async function identify(req, res, next) {
    const auth = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '');
    requireThat(auth, 401, 'Cần đăng nhập.');
    const user = await one(db, `SELECT u.*, t.session_id FROM auth_tokens t JOIN users u ON u.id = t.user_id
      WHERE t.token_hash = $1 AND t.purpose = 'ACCESS' AND t.expires_at > now() AND t.revoked_at IS NULL`,
      [digest(auth[1])]);
    requireThat(user, 401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    req.sessionId = user.session_id;
    req.user = sessionProfile(user);
    next();
  }

  async function deliver(user, purpose) {
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const hash = codeDigest(user.id, purpose, code);
    await db.query(`INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at)
      VALUES ($1, $2, $3, now() + interval '15 minutes')
      ON CONFLICT (user_id, purpose) WHERE purpose IN ('PASSWORD_RESET', 'EMAIL_VERIFY')
      DO UPDATE SET token_hash = excluded.token_hash, created_at = excluded.created_at,
        expires_at = excluded.expires_at, revoked_at = NULL`, [hash, user.id, codePurposes[purpose]]);
    try {
      await onCode({ email: user.email, purpose, code });
    } catch {
      await db.query('DELETE FROM auth_tokens WHERE token_hash = $1', [hash]);
      console.error('Không thể chuyển thư BKonnect tới dịch vụ email.');
      return false;
    }
    return true;
  }

  // Six digits can be guessed, so cap tries per account. Requesting a new code does not reset the cap.
  const limitCodeTries = (purpose, email) => limit('code:' + purpose + ':' + email, 5);

  async function consumeCode(client, email, purpose, code) {
    const user = await findEmail(client, email);
    const used = user && await one(client, `DELETE FROM auth_tokens
      WHERE user_id = $1 AND purpose = $2 AND token_hash = $3 AND expires_at > now() AND revoked_at IS NULL
      RETURNING user_id`, [user.id, codePurposes[purpose], codeDigest(user.id, purpose, code)]);
    requireThat(used, 400, 'Mã không hợp lệ hoặc đã hết hạn.');
    return used.user_id;
  }

  api.use('/auth', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    limit('requests:' + req.ip, 120);
    next();
  });

  api.post('/auth/register', async (req, res) => {
    limit('register:' + req.ip, 20);
    fields(req.body, ['fullName', 'studentId', 'email', 'password']);
    const fullName = text(req.body.fullName, 'fullName');
    const studentId = text(req.body.studentId, 'studentId');
    const email = emailOf(req.body.email);
    requireThat(fullName.length <= 120 && /^\d{6,12}$/.test(studentId), 400, 'Tên hoặc MSSV không hợp lệ.');
    requireThat(!requireVerifiedEmail || onCode, 503, 'Chưa cấu hình xác minh email.');
    const passwordHash = await hashPassword(req.body.password);
    const { user, data } = await transaction(db, async client => {
      const created = await one(client, `INSERT INTO users (full_name, student_id, email, password_hash)
        VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING *`, [fullName, studentId, email, passwordHash]);
      requireThat(created, 409, 'MSSV hoặc email đã được sử dụng.');
      return { user: created, data: await session(client, created, new Date(Date.now() + 30 * day)) };
    });
    if (requireVerifiedEmail) data.verificationSent = await deliver(user, 'verify');
    ok(res, data, 201);
  });

  api.post('/auth/login', async (req, res) => {
    fields(req.body, ['identifier', 'password', 'remember']);
    const identifier = text(req.body.identifier, 'identifier').toLowerCase();
    requireThat(req.body.remember === undefined || typeof req.body.remember === 'boolean', 400, 'remember không hợp lệ.');
    limit('login:' + req.ip + ':' + digest(identifier), 10);
    const user = /^\d+$/.test(identifier)
      ? await one(db, 'SELECT * FROM users WHERE student_id = $1', [identifier])
      : await findEmail(db, identifier.includes('@') ? identifier : identifier + '@hcmut.edu.vn');
    const candidate = await hashPassword(req.body.password, user?.password_hash.split(':')[0]);
    const data = await transaction(db, async client => {
      // A password reset may have finished while scrypt ran.
      const current = user && await lockUser(client, user.id);
      requireThat(current && Buffer.byteLength(current.password_hash) === Buffer.byteLength(candidate)
        && timingSafeEqual(Buffer.from(candidate), Buffer.from(current.password_hash)),
        401, 'Thông tin đăng nhập không hợp lệ.');
      return session(client, current, new Date(Date.now() + (req.body.remember === false ? 1 : 30) * day));
    });
    ok(res, data);
  });

  api.post('/auth/refresh-token', async (req, res) => {
    fields(req.body, ['refreshToken']);
    const hash = digest(text(req.body.refreshToken, 'refreshToken'));
    const data = await transaction(db, async client => {
      const active = `SELECT user_id, session_id, expires_at FROM auth_tokens WHERE token_hash = $1
        AND purpose = 'REFRESH' AND expires_at > now() + interval '1 second' AND revoked_at IS NULL`;
      const owner = await one(client, active, [hash]);
      const user = owner && await lockUser(client, owner.user_id);
      // Read again under the lock: a parallel request may have used this token.
      const row = user && await one(client, active, [hash]);
      requireThat(row, 401, 'Phiên đăng nhập đã hết hạn.');
      await client.query('DELETE FROM auth_tokens WHERE session_id = $1', [row.session_id]);
      return session(client, user, row.expires_at);
    });
    ok(res, data);
  });

  api.get('/auth/me', identify, (req, res) => ok(res, req.user));
  api.post('/auth/logout', identify, async (req, res) => {
    await db.query('DELETE FROM auth_tokens WHERE session_id = $1', [req.sessionId]);
    ok(res, { loggedOut: true });
  });

  for (const [path, purpose] of [['forgot-password', 'reset'], ['resend-verification', 'verify']]) {
    api.post('/auth/' + path, async (req, res) => {
      fields(req.body, ['email']);
      const email = emailOf(req.body.email);
      requireThat(onCode, 503, 'Chưa cấu hình dịch vụ email.');
      limit('mail:' + purpose + ':' + email, 5);
      const user = await findEmail(db, email);
      if (user && (purpose === 'reset' || !user.email_verified)) await deliver(user, purpose);
      ok(res, { message: 'Nếu tài khoản phù hợp, bạn sẽ nhận được email hướng dẫn.' });
    });
  }

  api.post('/auth/verify-email', async (req, res) => {
    fields(req.body, ['email', 'code']);
    const email = emailOf(req.body.email);
    const code = text(req.body.code, 'code');
    limitCodeTries('verify', email);
    await transaction(db, async client => {
      const userId = await consumeCode(client, email, 'verify', code);
      await client.query('UPDATE users SET email_verified = true WHERE id = $1', [userId]);
    });
    ok(res, { verified: true });
  });

  api.post('/auth/reset-password', async (req, res) => {
    limit('reset:' + req.ip, 10);
    fields(req.body, ['email', 'code', 'password']);
    const email = emailOf(req.body.email);
    const code = text(req.body.code, 'code');
    checkPassword(req.body.password);
    limitCodeTries('reset', email);
    const hash = await hashPassword(req.body.password);
    await transaction(db, async client => {
      const userId = await consumeCode(client, email, 'reset', code);
      await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, userId]);
      await client.query("DELETE FROM auth_tokens WHERE user_id = $1 AND purpose IN ('ACCESS', 'REFRESH')", [userId]);
    });
    ok(res, { reset: true });
  });

  return function authenticate(req, res, next) {
    return identify(req, res, () => {
      requireThat(!requireVerifiedEmail || req.user.verified, 403, 'Hãy xác thực email trường.');
      next();
    });
  };
}

module.exports = { installAuth, createCodeSender };
