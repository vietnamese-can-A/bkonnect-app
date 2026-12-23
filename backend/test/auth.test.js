const { createHash } = require('node:crypto');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, expire } = require('./helpers');
const { createCodeSender } = require('../src/auth');

const account = {
  fullName: 'Nguyễn Minh An', email: 'an.test@hcmut.edu.vn',
  studentId: '2200123', password: 'local-test-only',
};

test('registration, login, rotation, expiry and logout keep credentials private', async t => {
  const { call, db } = await fixture(t);
  const signup = body => call('POST', '/auth/register', body, undefined, 201);
  await call('POST', '/auth/register', { ...account, email: 'user@example.com' }, undefined, 400);
  await call('POST', '/auth/register', { ...account, verified: true }, undefined, 400);
  const first = await signup(account);
  await call('POST', '/auth/register', account, undefined, 409);
  assert.equal(first.user.verified, false);
  assert.equal(first.user.email, account.email);
  assert.equal(first.user.passwordHash, undefined);
  const { rows: [stored] } = await db.query('SELECT password_hash FROM users WHERE id = $1', [first.user.id]);
  assert.notEqual(stored.password_hash, account.password);
  const credentials = { identifier: account.studentId, password: account.password };
  await call('POST', '/auth/login', { ...credentials, password: 'incorrect' }, undefined, 401);
  const login = await call('POST', '/auth/login', credentials);
  assert.equal(login.user.id, first.user.id);
  const refresh = { refreshToken: login.refreshToken };
  const rotated = await call('POST', '/auth/refresh-token', refresh);
  assert.notEqual(rotated.refreshToken, login.refreshToken);
  await call('POST', '/auth/refresh-token', refresh, undefined, 401);
  await call('GET', '/auth/me', undefined, login.accessToken, 401);
  await call('POST', '/auth/logout', {}, rotated.accessToken);
  await call('GET', '/auth/me', undefined, rotated.accessToken, 401);
  await call('POST', '/auth/refresh-token', { refreshToken: rotated.refreshToken }, undefined, 401);
  assert.equal((await call('GET', '/auth/me', undefined, first.accessToken)).id, first.user.id);
  await expire(db, 'ACCESS');
  await call('GET', '/auth/me', undefined, first.accessToken, 401);
});

test('one-use codes are purpose-bound, expire and revoke all sessions on reset', async t => {
  const messages = [];
  const { call, db } = await fixture(t, { requireVerifiedEmail: true, onCode: msg => messages.push(msg) });
  const signup = await call('POST', '/auth/register', account, undefined, 201);
  const { email } = account;
  const verify = messages[0];
  assert.equal(verify.purpose, 'verify');
  assert.ok(!JSON.stringify(signup).includes(verify.code));
  await call('GET', '/lost-posts', undefined, signup.accessToken, 403);
  await call('POST', '/auth/verify-email', { email, code: verify.code });
  await call('POST', '/auth/verify-email', { email, code: verify.code }, undefined, 400);
  await call('GET', '/lost-posts', undefined, signup.accessToken);
  const unknown = await call('POST', '/auth/forgot-password', { email: 'nobody@hcmut.edu.vn' });
  const response = await call('POST', '/auth/forgot-password', { email });
  assert.deepEqual(unknown, response);
  assert.equal(messages.length, 2);
  const reset = messages[1];
  assert.equal(reset.purpose, 'reset');
  assert.ok(!JSON.stringify(response).includes(reset.code));
  await call('POST', '/auth/verify-email', { email, code: reset.code }, undefined, 400);
  const password = 'new-local-password';
  const resetPassword = (code, status) =>
    call('POST', '/auth/reset-password', { email, code, password }, undefined, status);
  await expire(db, 'PASSWORD_RESET');
  await resetPassword(reset.code, 400);
  await call('POST', '/auth/forgot-password', { email });
  await resetPassword(messages[2].code, 200);
  await resetPassword(messages[2].code, 400);
  await call('GET', '/auth/me', undefined, signup.accessToken, 401);
  await call('POST', '/auth/refresh-token', { refreshToken: signup.refreshToken }, undefined, 401);
  await call('POST', '/auth/login', { identifier: email, password: account.password }, undefined, 401);
  const login = await call('POST', '/auth/login', { identifier: 'an.test', password });
  assert.equal(login.user.verified, true);
});

test('email delivery cannot downgrade to local codes in production', () => {
  assert.equal(createCodeSender({ NODE_ENV: 'production' }), undefined);
  assert.throws(() => createCodeSender({ MAIL_WEBHOOK_URL: 'http://example.com/mail', MAIL_WEBHOOK_TOKEN: 'test' }));
});

test('Gmail sends codes from the configured account', async t => {
  const gmail = { GMAIL_USER: 'sender@gmail.com', GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop' };
  let options, failure;
  const sent = [];
  const send = createCodeSender({ NODE_ENV: 'production', ...gmail }, undefined, value => {
    options = value;
    return { sendMail: async mail => { if (failure) throw failure; sent.push(mail); } };
  });
  assert.equal(options.host, 'smtp.gmail.com');
  assert.equal(options.secure, true);
  assert.deepEqual(options.auth, { user: 'sender@gmail.com', pass: 'abcdefghijklmnop' });
  await send({ email: account.email, purpose: 'verify', code: 'verify-code' });
  await send({ email: account.email, purpose: 'reset', code: 'reset-code' });
  assert.deepEqual(sent.map(mail => mail.to), [account.email, account.email]);
  assert.match(sent[0].text, /verify-code/);
  assert.match(sent[1].text, /reset-code/);
  assert.notEqual(sent[0].subject, sent[1].subject);

  const log = t.mock.method(console, 'error', () => {});
  failure = Object.assign(new Error('private server reply'), { code: 'EAUTH' });
  await assert.rejects(send({ email: account.email, purpose: 'verify', code: 'secret-code' }));
  assert.match(log.mock.calls[0].arguments.join(' '), /GMAIL_APP_PASSWORD/);
  assert.doesNotMatch(log.mock.calls[0].arguments.join(' '), /private|secret-code|abcd/);

  assert.throws(() => createCodeSender({ GMAIL_USER: gmail.GMAIL_USER }));
  assert.throws(() => createCodeSender({ ...gmail, GMAIL_APP_PASSWORD: 'normal password' }));
  assert.throws(() => createCodeSender({ ...gmail, RESEND_API_KEY: 'key', MAIL_FROM: 'a@example.com' }));
});

test('six-digit codes belong to one account and stop accepting guesses', async t => {
  const messages = [];
  const { call, db, signup } = await fixture(t, { requireVerifiedEmail: true, onCode: msg => messages.push(msg) });
  await signup(1);
  await signup(2);
  const [first, second] = messages;
  assert.match(first.code, /^\d{6}$/);
  const wrong = first.code === '000000' ? '000001' : '000000';
  const verify = (email, code, status) => call('POST', '/auth/verify-email', { email, code }, undefined, status);

  // Give both accounts the same code by reusing the hash input that the server uses.
  const { rows: [user] } = await db.query('SELECT id FROM users WHERE email = $1', [second.email]);
  const hash = createHash('sha256').update('verify:' + user.id + ':' + first.code).digest('hex');
  await db.query("UPDATE auth_tokens SET token_hash = $1 WHERE user_id = $2 AND purpose = 'EMAIL_VERIFY'", [hash, user.id]);
  await verify(second.email, first.code, 200);

  for (let i = 0; i < 5; i++) await verify(first.email, wrong, 400);
  await verify(first.email, first.code, 429);
  await call('POST', '/auth/resend-verification', { email: first.email });
  await verify(first.email, messages.at(-1).code, 429);
});
