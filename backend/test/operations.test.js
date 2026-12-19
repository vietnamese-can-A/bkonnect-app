const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { fixture } = require('./helpers');
const { createCodeSender } = require('../src/auth');

test('Resend config builds purpose-specific mail without calling a live service', async () => {
  let sent;
  const config = { NODE_ENV: 'production', RESEND_API_KEY: 'test-only', MAIL_FROM: 'demo@example.test' };
  const sender = createCodeSender(config, async (url, init) => {
    assert.equal(url, 'https://api.resend.com/emails');
    sent = JSON.parse(init.body);
    return new Response('{}');
  });
  const email = 'recipient@example.test';
  await sender({ email, code: 'sample-code', purpose: 'reset' });
  assert.deepEqual(sent.to, [email]);
  assert.match(sent.subject, /Đặt lại/);
  assert.match(sent.text, /sample-code/);
  await assert.rejects(createCodeSender(config, async () => new Response('', { status: 503 }))({
    email, purpose: 'verify', code: 'example',
  }));
  assert.throws(() => createCodeSender({ RESEND_API_KEY: 'test' }));
});

test('Prometheus reports only aggregate usage and HTTP totals with operator credentials', async t => {
  const metricsToken = randomBytes(32).toString('hex');
  const f = await fixture(t, { metricsToken });
  const url = new URL('/metrics', f.base);
  assert.equal((await fetch(url)).status, 403);
  const a = await f.signup(1);
  const b = await f.signup(2);
  const item = await f.call('POST', '/items', { title: 'test-only-title', campusCode: 'DA',
    buildingId: 'H1', categoryCode: 'BOOK', room: '104', holdingStatus: 'KEEPING_BY_SELF' }, b.accessToken, 201);
  await f.call('POST', '/items/' + item.id + '/claim', { note: 'test-only-note' }, a.accessToken, 201);
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + metricsToken } });
  const body = await res.text();
  assert.match(body, /bkonnect_claims\{status="PENDING"\} 1/);
  assert.match(body, /bkonnect_api_requests_total\{code="2xx"\} 4/);
  assert.ok(!body.includes('test-only') && !body.includes(item.id) && !body.includes(a.user.email));
});
