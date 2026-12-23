const { Buffer } = require('node:buffer');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./helpers');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
function form(bytes = png) {
  const data = new FormData();
  data.append('file', new File([bytes], 'ảnh.png', { type: 'image/png' }));
  return data;
}

test('ảnh minh chứng chỉ mở được bởi người gửi và người nhặt, qua đường dẫn ký có hạn', async t => {
  const f = await fixture(t);
  const { call } = f;
  const [finder, owner, other] = (await Promise.all([1, 2, 3].map(f.signup))).map(session => session.accessToken);
  const item = await call('POST', '/items', { title: 'Ví da', categoryCode: 'WALLET_BAG', campusCode: 'DA',
    buildingId: 'H1', room: '101', holdingStatus: 'KEEPING_BY_SELF' }, finder, 201);
  await call('POST', '/claim-photos', form(), undefined, 401);
  await call('POST', '/claim-photos', form(Buffer.from('not an image')), owner, 415);
  const { proofPhoto } = await call('POST', '/claim-photos', form(), owner, 201);

  const claimPath = '/items/' + item.id + '/claim';
  const note = 'Có vé xem phim';
  // A photo belongs to whoever uploaded it, and only a generated name is accepted.
  await call('POST', claimPath, { note, proofPhoto }, other, 400);
  await call('POST', claimPath, { note, proofPhoto: '../' + proofPhoto }, owner, 400);
  const plain = await call('POST', claimPath, { note }, other, 201);
  assert.equal(plain.hasPhoto, false);
  await call('GET', '/claims/' + plain.id + '/photo', undefined, finder, 404);
  const claim = await call('POST', claimPath, { note, proofPhoto }, owner, 201);
  assert.equal(claim.hasPhoto, true);
  assert.ok(!JSON.stringify(claim).includes(proofPhoto));

  const photoPath = '/claims/' + claim.id + '/photo';
  await call('GET', photoPath, undefined, other, 404);
  await call('GET', photoPath, undefined, undefined, 401);
  const open = async (url, change = () => {}) => {
    const { pathname, searchParams } = new URL(url);
    change(searchParams);
    return fetch(new URL(pathname + '?' + searchParams, f.base));
  };
  for (const reader of [owner, finder]) {
    const { url } = await call('GET', photoPath, undefined, reader);
    const response = await open(url);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
  }
  const { url } = await call('GET', photoPath, undefined, finder);
  for (const change of [
    query => query.delete('signature'),
    query => query.set('signature', 'x'),
    query => query.set('expires', Number(query.get('expires')) + 3600),
    query => query.append('expires', '1'),
  ]) assert.equal((await open(url, change)).status, 403);
  // The public folder must not contain it.
  assert.equal((await fetch(new URL('/uploads/' + proofPhoto, f.base))).status, 404);

  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 6 * 60 * 1000);
  assert.equal((await open(url)).status, 403);
});

test('bài mất lưu khoảng thời gian, từ chối khoảng bị đảo và cho phép bỏ khoảng', async t => {
  const { call, signup } = await fixture(t);
  const { accessToken: owner } = await signup(1);
  const lost = await call('POST', '/lost-posts', { itemName: 'Ví', category: 'Ví', possibleLocations: ['H1'],
    lostAt: '2026-12-02T01:00:00.000Z', lostUntil: '2026-12-02T05:00:00.000Z' }, owner, 201);
  const path = '/lost-posts/' + lost.id;
  assert.equal(lost.lostUntil, '2026-12-02T05:00:00.000Z');
  await call('PATCH', path, { lostUntil: '2026-12-01T05:00:00.000Z' }, owner, 400);
  assert.equal((await call('PATCH', path, { itemName: 'Ví da' }, owner)).lostUntil, lost.lostUntil);
  assert.equal((await call('PATCH', path, { lostUntil: '' }, owner)).lostUntil, undefined);
  assert.equal((await call('GET', path, undefined, owner)).lostUntil, undefined);
});
