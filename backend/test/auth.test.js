const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./helpers');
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
  const stored = db.prepare('SELECT passwordHash FROM users WHERE id = ?').get(first.user.id);
  assert.notEqual(stored.passwordHash, account.password);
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
  db.exec('UPDATE sessions SET accessUntil = 0');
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
  db.exec('UPDATE auth_codes SET expires = 0');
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
