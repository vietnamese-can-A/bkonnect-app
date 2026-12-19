const { Buffer } = require('node:buffer');
const { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { transaction } = require('./db');
const { requireThat, fields, text } = require('./validation');

const derive = promisify(scrypt);
const minute = 60_000;
const day = 1440 * minute;
const digest = value => createHash('sha256').update(value).digest('hex');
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
  const { id, fullName, studentId, email } = user;
  return { id, fullName, studentId, email, verified: Boolean(user.verified), role: 'STUDENT' };
}

// No delivery destination is accepted from the client. Codes never appear in HTTP responses.
function createCodeSender(env = process.env, sendRequest = fetch) {
  const { MAIL_WEBHOOK_URL: url, MAIL_WEBHOOK_TOKEN: key } = env;
  const { RESEND_API_KEY: apiKey, MAIL_FROM: from } = env;
  if (apiKey || from) {
    if (!apiKey || !from || url || key) {
      throw new Error('Cấu hình một dịch vụ gửi thư. Resend cần RESEND_API_KEY và MAIL_FROM.');
    }
    return async ({ email, code, purpose }) => {
      const title = purpose === 'verify' ? 'Xác minh email BKonnect' : 'Đặt lại mật khẩu BKonnect';
      const response = await sendRequest('https://api.resend.com/emails', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from, to: [email], subject: title,
          text: title + '\n\nMã dùng một lần của bạn là ' + code +
            '\n\nMã có hiệu lực 15 phút. Không chia sẻ mã. Nếu không yêu cầu, hãy bỏ qua email này.',
        }),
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
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      accessHash TEXT PRIMARY KEY,
      refreshHash TEXT NOT NULL UNIQUE,
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      accessUntil INTEGER NOT NULL,
      refreshUntil INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(userId);
    CREATE TABLE IF NOT EXISTS auth_codes (
      userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL,
      codeHash TEXT NOT NULL,
      expires INTEGER NOT NULL,
      PRIMARY KEY (userId, purpose)
    );
  `);
  const limit = rateLimiter();
  const findEmail = db.prepare('SELECT * FROM users WHERE email = ?');
  const findId = db.prepare('SELECT * FROM users WHERE id = ?');
  function session(user, refreshUntil) {
    const accessToken = token();
    const refreshToken = token();
    const now = Date.now();
    db.prepare('DELETE FROM sessions WHERE refreshUntil <= ?').run(now);
    db.prepare('INSERT INTO sessions (accessHash,refreshHash,userId,accessUntil,refreshUntil) VALUES (?,?,?,?,?)')
      .run(digest(accessToken), digest(refreshToken), user.id, Math.min(now + 15 * minute, refreshUntil), refreshUntil);
    return { user: sessionProfile(user), accessToken, refreshToken };
  }

  function sessionProfile(user) {
    return { ...profile(user), requiresVerification: requireVerifiedEmail && !user.verified };
  }

  function identify(req, res, next) {
    const auth = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '');
    requireThat(auth, 401, 'Cần đăng nhập.');
    req.accessHash = digest(auth[1]);
    const user = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON s.userId = u.id
      WHERE s.accessHash = ? AND s.accessUntil > ?`).get(req.accessHash, Date.now());
    requireThat(user, 401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    req.user = sessionProfile(user);
    next();
  }

  async function deliver(user, purpose) {
    const code = randomBytes(16).toString('hex');
    const hash = digest(code);
    db.prepare(`INSERT INTO auth_codes (userId,purpose,codeHash,expires) VALUES (?,?,?,?)
      ON CONFLICT(userId,purpose) DO UPDATE SET codeHash=excluded.codeHash, expires=excluded.expires`)
      .run(user.id, purpose, hash, Date.now() + 15 * minute);
    try {
      await onCode({ email: user.email, purpose, code });
    } catch {
      db.prepare('DELETE FROM auth_codes WHERE codeHash = ?').run(hash);
      console.error('Không thể chuyển thư BKonnect tới dịch vụ email.');
      return false;
    }
    return true;
  }

  function consumeCode(email, purpose, code) {
    const user = findEmail.get(email);
    const used = user && db.prepare(`DELETE FROM auth_codes
      WHERE userId = ? AND purpose = ? AND codeHash = ? AND expires > ?`)
      .run(user.id, purpose, digest(code), Date.now());
    requireThat(used?.changes === 1, 400, 'Mã không hợp lệ hoặc đã hết hạn.');
    return user;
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
    const user = transaction(db, () => {
      const id = randomUUID();
      const created = db.prepare(`INSERT INTO users (id,fullName,studentId,email,passwordHash,createdAt)
        VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING`)
        .run(id, fullName, studentId, email, passwordHash, new Date().toISOString());
      requireThat(created.changes === 1, 409, 'MSSV hoặc email đã được sử dụng.');
      return findId.get(id);
    });
    const data = session(user, Date.now() + 30 * day);
    if (requireVerifiedEmail) data.verificationSent = await deliver(user, 'verify');
    ok(res, data, 201);
  });

  api.post('/auth/login', async (req, res) => {
    fields(req.body, ['identifier', 'password', 'remember']);
    const identifier = text(req.body.identifier, 'identifier').toLowerCase();
    requireThat(req.body.remember === undefined || typeof req.body.remember === 'boolean', 400, 'remember không hợp lệ.');
    limit('login:' + req.ip + ':' + digest(identifier), 10);
    const user = /^\d+$/.test(identifier)
      ? db.prepare('SELECT * FROM users WHERE studentId = ?').get(identifier)
      : findEmail.get(identifier.includes('@') ? identifier : identifier + '@hcmut.edu.vn');
    const candidate = await hashPassword(req.body.password, user?.passwordHash.split(':')[0]);
    // A password reset may have finished while scrypt ran.
    const current = user && findId.get(user.id);
    requireThat(current && Buffer.byteLength(current.passwordHash) === Buffer.byteLength(candidate)
      && timingSafeEqual(Buffer.from(candidate), Buffer.from(current.passwordHash)),
      401, 'Thông tin đăng nhập không hợp lệ.');
    ok(res, session(current, Date.now() + (req.body.remember === false ? 1 : 30) * day));
  });

  api.post('/auth/refresh-token', (req, res) => {
    fields(req.body, ['refreshToken']);
    const hash = digest(text(req.body.refreshToken, 'refreshToken'));
    const data = transaction(db, () => {
      const row = db.prepare('SELECT * FROM sessions WHERE refreshHash = ? AND refreshUntil > ?').get(hash, Date.now());
      requireThat(row, 401, 'Phiên đăng nhập đã hết hạn.');
      db.prepare('DELETE FROM sessions WHERE refreshHash = ?').run(hash);
      return session(findId.get(row.userId), row.refreshUntil);
    });
    ok(res, data);
  });

  api.get('/auth/me', identify, (req, res) => ok(res, req.user));
  api.post('/auth/logout', identify, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE accessHash = ?').run(req.accessHash);
    ok(res, { loggedOut: true });
  });

  for (const [path, purpose] of [['forgot-password', 'reset'], ['resend-verification', 'verify']]) {
    api.post('/auth/' + path, async (req, res) => {
      fields(req.body, ['email']);
      const email = emailOf(req.body.email);
      requireThat(onCode, 503, 'Chưa cấu hình dịch vụ email.');
      limit('mail:' + purpose + ':' + email, 5);
      const user = findEmail.get(email);
      if (user && (purpose === 'reset' || !user.verified)) await deliver(user, purpose);
      ok(res, { message: 'Nếu tài khoản phù hợp, bạn sẽ nhận được email hướng dẫn.' });
    });
  }

  api.post('/auth/verify-email', (req, res) => {
    fields(req.body, ['email', 'code']);
    const email = emailOf(req.body.email);
    const code = text(req.body.code, 'code');
    transaction(db, () => {
      const user = consumeCode(email, 'verify', code);
      db.prepare('UPDATE users SET verified = 1 WHERE id = ?').run(user.id);
    });
    ok(res, { verified: true });
  });

  api.post('/auth/reset-password', async (req, res) => {
    limit('reset:' + req.ip, 10);
    fields(req.body, ['email', 'code', 'password']);
    const email = emailOf(req.body.email);
    const code = text(req.body.code, 'code');
    const hash = await hashPassword(req.body.password);
    transaction(db, () => {
      const user = consumeCode(email, 'reset', code);
      db.prepare('UPDATE users SET passwordHash = ? WHERE id = ?').run(hash, user.id);
      db.prepare('DELETE FROM sessions WHERE userId = ?').run(user.id);
    });
    ok(res, { reset: true });
  });

  return function authenticate(req, res, next) {
    identify(req, res, () => {
      requireThat(!requireVerifiedEmail || req.user.verified, 403, 'Hãy xác thực email trường.');
      next();
    });
  };
}

module.exports = { installAuth, createCodeSender };
