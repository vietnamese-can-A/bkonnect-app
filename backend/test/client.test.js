const { Buffer } = require('node:buffer');
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, expire } = require('./helpers');
const { createClient } = require('../../src/services/client.ts');

const input = { fullName: 'An Test', email: 'antest@hcmut.edu.vn', studentId: '1234567', password: 'password-for-test' };
function device() {
  let value = null;
  return { load: async () => value, save: async next => { value = next; } };
}

test('mobile client verifies, restores, rotates once for parallel requests, logs out and resets', async t => {
  const messages = [];
  const f = await fixture(t, { requireVerifiedEmail: true, onCode: m => messages.push(m) });
  const storage = device();
  const client = createClient(f.base, storage);
  assert.equal(await client.restore(), null);
  const user = await client.authenticate('register', input, false);
  assert.equal(user.requiresVerification, true);
  assert.equal(await storage.load(), null);
  assert.equal((await client.apiFetch('/items/feed')).statusCode, 403);
  await client.code('resend-verification', { email: input.email });
  await assert.rejects(client.code('verify-email', { email: input.email, code: messages[0].code }));
  await client.code('verify-email', { email: input.email, code: messages[1].code });
  assert.equal((await client.restore()).requiresVerification, false);
  await client.logout();
  const login = { identifier: input.studentId, password: input.password, remember: true };
  await assert.rejects(client.authenticate('login', { ...login, password: 'invalid-test' }, true));
  await client.authenticate('login', login, true);
  const saved = await storage.load();
  assert.ok(saved.refreshToken);
  const reopened = createClient(f.base, storage);
  assert.equal((await reopened.restore()).id, user.id);
  await expire(f.db, 'ACCESS');
  const replies = await Promise.all(['/items/feed', '/user/activities', '/master-data'].map(path => reopened.apiFetch(path)));
  assert.ok(replies.every(r => r.success));
  assert.notEqual((await storage.load()).refreshToken, saved.refreshToken);
  await reopened.logout();
  assert.equal(await storage.load(), null);
  assert.equal((await f.db.query('SELECT 1 FROM auth_tokens')).rowCount, 0);
  await client.authenticate('login', login, true);
  await reopened.code('forgot-password', { email: input.email });
  const password = 'different-local-password';
  await reopened.code('reset-password', { email: input.email, code: messages.at(-1).code, password });
  assert.equal(await client.restore(), null);
  assert.equal(await storage.load(), null);
  await assert.rejects(client.authenticate('login', login, true));
  assert.equal((await client.authenticate('login', { ...login, password }, false)).verified, true);
});

test('web preflight accepts Expo on either local port and rejects other origins', async t => {
  const f = await fixture(t);
  for (const origin of ['http://localhost:8082','http://127.0.0.1:8081','https://invalid.example']) {
    const response = await fetch(f.base + '/auth/login', { method: 'OPTIONS', headers: { Origin: origin } });
    const allowed = !origin.includes('invalid');
    assert.equal(response.status, allowed ? 204 : 403);
    assert.equal(response.headers.get('access-control-allow-origin'), allowed ? origin : null);
  }
});

test('two separate client sessions share posts, match, submit evidence, accept and confirm', async t => {
  const f = await fixture(t);
  const a = createClient(f.base, device());
  const b = createClient(f.base, device());
  await a.authenticate('register', input, false);
  await b.authenticate('register', { ...input, studentId: '2345678', email: 'btest@hcmut.edu.vn' }, false);
  async function post(client, path, body) {
    const result = await client.apiFetch(path, { method: 'POST', body });
    assert.ok(result.success, result.message);
    return result.data;
  }
  const lost = await post(a, '/lost-posts', { category: 'KEY', itemName: 'Chìa khóa', possibleLocations: ['H1'], lostAt: new Date().toISOString() });
  const found = await post(b, '/items', { categoryCode: 'KEY', title: 'Chìa khóa', campusCode: 'DA',
    buildingId: 'bld_h1', room: 'Tầng 1', holdingStatus: 'KEEPING_BY_SELF' });
  const activity = async client => (await client.apiFetch('/user/activities')).data;
  assert.equal((await activity(a)).matchedFoundPosts[0].id, found.id);
  const claim = await post(a, '/items/' + found.id + '/claim', { lostPostId: lost.id, note: 'Dây màu đỏ' });
  const path = '/claims/' + claim.id;
  assert.equal((await activity(b)).claims[0].itemTitle, found.title);
  await post(b, path + '/accept');
  assert.equal((await post(b, path + '/confirm')).status, 'ACCEPTED');
  await post(a, path + '/confirm');
  assert.equal((await activity(a)).lostReports[0].status, 'RECOVERED');
  assert.equal((await activity(b)).foundPosts[0].status, 'RETURNED');
});

test('a lost report keeps the uploaded photo URL and bytes, including after token renewal', async t => {
  const f = await fixture(t);
  const client = createClient(f.base, device());
  await client.authenticate('register', input, false);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  const photo = new File([png], 'ví đen.png', { type: 'image/png' });
  await expire(f.db, 'ACCESS');
  const imageUri = await client.uploadPhoto(photo);
  const report = await client.apiFetch('/lost-posts', {
    method: 'POST',
    body: { itemName: 'Ví đen', category: 'Ví', possibleLocations: ['H1'], lostAt: new Date().toISOString(), imageUri },
  });
  assert.equal(report.statusCode, 201, report.message);
  const saved = await client.apiFetch('/lost-posts/' + report.data.id);
  assert.equal(saved.data.imageUri, imageUri);
  const response = await fetch(new URL(new URL(imageUri).pathname, f.base));
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
  assert.match(await client.uploadClaimPhoto(photo), /^[0-9a-f-]{36}\.png$/);
  await assert.rejects(client.uploadPhoto(new File(['bad image'], 'bad.png', { type: 'image/png' })), /PNG hoặc JPEG/);
});
