const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./helpers');

const wallet = {
  title: 'Ví da màu đen', categoryCode: 'WALLET_BAG', campusCode: 'DA',
  buildingId: 'Tòa H1', room: '101', holdingStatus: 'KEEPING_BY_SECURITY',
  foundAt: '2026-11-28T09:15:00+07:00', description: '', imageUrl: '',
};

test('feed normalizes names/codes, filters before pagination and opens the same item across users', async t => {
  const { call, signup } = await fixture(t);
  const finder = await signup(1);
  const { accessToken: reader } = await signup(2);
  const master = await call('GET', '/master-data', undefined, reader);
  assert.ok(master.campuses.find(c => c.code === 'DA').buildings.some(b => b.id === 'bld_h1'));
  const first = await call('POST', '/items', wallet, finder.accessToken, 201);
  const second = await call('POST', '/items', { ...wallet, buildingId: 'bld_h1', room: '202' }, finder.accessToken, 201);
  await call('POST', '/items', { ...wallet, buildingId: 'bld_a5', campusCode: 'LTK' }, finder.accessToken, 201);
  const params = new URLSearchParams({ campus: 'Cơ sở 2 (Dĩ An)', category: 'Ví & Ba lô',
    building: 'H1', q: 'vi da mau den', limit: '1' });
  const page = await call('GET', '/items/feed?' + params, undefined, reader);
  assert.deepEqual(page.pagination, { currentPage: 1, totalPages: 2, totalItems: 2, hasNextPage: true });
  assert.equal(page.items[0].id, second.itemId);
  params.set('page', '2');
  const last = await call('GET', '/items/feed?' + params, undefined, reader);
  assert.equal(last.items[0].id, first.itemId);
  const item = await call('GET', '/items/' + first.itemId, undefined, reader);
  assert.equal(item.building, 'Tòa H1');
  assert.equal(item.specificLocation, wallet.room);
  assert.equal(item.finder.userId, finder.user.id);
  assert.equal(item.finder.email, undefined);
  assert.ok(!JSON.stringify(item).includes(finder.user.studentId));
  await call('GET', '/items/feed?limit=-1', undefined, reader, 400);
  await call('GET', '/items/feed?page=2&page=3', undefined, reader, 400);
});

test('a finder owns edits, cannot forge status, and closing an item rejects outstanding claims', async t => {
  const { call, signup } = await fixture(t);
  const { accessToken: a } = await signup(1);
  const { accessToken: b } = await signup(2);
  await call('POST', '/items', { ...wallet, status: 'RETURNED' }, b, 400);
  await call('POST', '/items', { ...wallet, imageUrl: 'file:///tmp/a.jpg' }, b, 400);
  const item = await call('POST', '/items', wallet, b, 201);
  const path = '/items/' + item.id;
  await call('PATCH', path, { title: 'Đổi tên' }, a, 403);
  await call('DELETE', path, undefined, a, 403);
  const changed = await call('PATCH', path, { title: 'Ví vải' }, b);
  assert.equal(changed.title, 'Ví vải');
  assert.equal(changed.room, wallet.room);
  assert.equal((await call('GET', '/items/feed?search=vi+da', undefined, a)).items.length, 0);
  const claim = await call('POST', path + '/claim', { note: 'Có ảnh bên trong' }, a, 201);
  const closed = await call('POST', path + '/close', {}, b);
  assert.equal(closed.status, 'CLOSED');
  assert.equal((await call('GET', '/claims/' + claim.id, undefined, a)).status, 'REJECTED');
  assert.equal((await call('GET', '/items/feed', undefined, a)).items.length, 0);
  await call('PATCH', path, { title: 'Đổi tên' }, b, 409);
  const fresh = await call('POST', '/items', wallet, b, 201);
  const next = '/items/' + fresh.id;
  const other = await call('POST', next + '/claim', { note: 'Dấu nhận diện khác' }, a, 201);
  await call('POST', '/claims/' + other.id + '/accept', {}, b);
  await call('PATCH', next, { room: '102' }, b, 409);
  await call('POST', next + '/close', {}, b, 409);
  await call('DELETE', next, undefined, b, 409);
  await call('POST', '/claims/' + other.id + '/reopen', {}, b);
  await call('DELETE', next, undefined, b, 204);
  await call('GET', next, undefined, a, 404);
});
