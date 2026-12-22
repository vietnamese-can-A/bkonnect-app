const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./helpers');

const report = {
  itemName: 'Ví', category: 'Ví da', possibleLocations: ['H1'],
  lostAt: '2026-11-28T01:00:00Z', privateDescription: 'Ảnh riêng',
};
const wallet = {
  title: 'Ví da', categoryCode: 'WALLET_BAG', campusCode: 'DA', buildingId: 'H1',
  room: '104', holdingStatus: 'KEEPING_BY_SELF',
};

async function setup(t) {
  const { call, signup, db } = await fixture(t);
  const a = await signup(1);
  const b = await signup(2);
  const c = await signup(3);
  const tokens = { a: a.accessToken, b: b.accessToken, c: c.accessToken };
  const request = (user, method, path, body, status) => call(method, path, body, tokens[user], status);
  const item = await request('b', 'POST', '/items', wallet, 201);
  return { request, db, a, b, c, item };
}

test('bài mất chỉ dành cho chủ bài, kiểm tra từng lần sửa và ẩn khi đã xóa', async t => {
  const { request, a } = await setup(t);
  await request('unknown', 'GET', '/lost-posts', undefined, 401);
  await request('a', 'POST', '/lost-posts', { ...report, ownerId: 'B' }, 400);
  const lost = await request('a', 'POST', '/lost-posts', report, 201);
  assert.equal(lost.ownerId, a.user.id);
  const path = '/lost-posts/' + lost.id;
  await request('b', 'POST', '/lost-posts', report, 201);
  assert.deepEqual((await request('a', 'GET', '/lost-posts')).map(p => p.id), [lost.id]);
  for (const method of ['GET', 'PATCH', 'DELETE']) await request('b', method, path, undefined, 404);
  await request('a', 'PATCH', path, { status: 'RECOVERED' }, 400);
  await request('a', 'PATCH', path, { lostUntil: '2020-01-01T00:00:00Z' }, 400);
  assert.equal((await request('a', 'PATCH', path, { itemName: 'Ví nâu' })).itemName, 'Ví nâu');
  await request('a', 'DELETE', path, undefined, 204);
  await request('a', 'GET', path, undefined, 404);
  assert.deepEqual(await request('a', 'GET', '/lost-posts'), []);
});

test('chỉ một claim giữ chỗ cho món đồ, cần hai tài khoản xác nhận', async t => {
  const { request, a, b, item } = await setup(t);
  const lost = await request('a', 'POST', '/lost-posts', report, 201);
  const route = '/items/' + item.id + '/claim';
  const evidence = { lostPostId: lost.id, note: 'Dấu riêng', contactPhone: '0900000000' };
  await request('c', 'POST', route, evidence, 404);
  await request('b', 'POST', route, evidence, 403);
  const first = await request('a', 'POST', route, evidence, 201);
  await request('a', 'POST', route, evidence, 409);
  const other = await request('c', 'POST', route, { note: 'Khác' }, 201);
  const path = '/claims/' + first.id;
  const visible = await request('b', 'GET', path);
  assert.equal(visible.note, evidence.note);
  assert.ok(!JSON.stringify(visible).includes(evidence.contactPhone));
  assert.ok(!JSON.stringify(await request('b', 'GET', '/claims')).includes(evidence.contactPhone));
  await request('c', 'GET', path, undefined, 404);
  assert.deepEqual((await request('c', 'GET', '/claims')).map(c => c.id), [other.id]);
  await request('a', 'POST', path + '/accept', undefined, 403);
  const decisions = await Promise.allSettled([first, other].map(c => request('b', 'POST', '/claims/' + c.id + '/accept')));
  assert.equal(decisions.filter(d => d.status === 'fulfilled').length, 1);
  const winner = decisions.find(d => d.status === 'fulfilled').value;
  const winnerPath = '/claims/' + winner.id;
  const loser = first.id === winner.id ? other : first;
  await request('b', 'POST', '/claims/' + loser.id + '/accept', undefined, 409);
  assert.equal(winner.contacts.finder, b.user.email);
  const owner = winner.claimantId === a.user.id ? 'a' : 'c';
  for (let i = 0; i < 2; i++) {
    assert.equal((await request(owner, 'POST', winnerPath + '/confirm')).status, 'ACCEPTED');
  }
  assert.equal((await request('b', 'GET', '/items/' + item.id)).status, 'OPEN');
  assert.equal((await request('b', 'POST', winnerPath + '/confirm')).status, 'COMPLETED');
  assert.equal((await request('b', 'GET', '/items/' + item.id)).status, 'RETURNED');
  assert.equal((await request('a', 'GET', '/lost-posts/' + lost.id)).status, winner.lostPostId ? 'RECOVERED' : 'SEARCHING');
  assert.equal((await request('b', 'GET', '/claims/' + loser.id)).status, 'REJECTED');
  await request(owner, 'POST', winnerPath + '/confirm');
  await request('b', 'POST', winnerPath + '/reopen', undefined, 409);
});

test('thất bại giải phóng bài và ẩn liên hệ; đóng bài từ chối claim chờ', async t => {
  const { request, item } = await setup(t);
  const lost = await request('a', 'POST', '/lost-posts', report, 201);
  const lp = '/lost-posts/' + lost.id;
  const create = () => request('a', 'POST', '/items/' + item.id + '/claim', {
    lostPostId: lost.id, note: 'Ảnh bên trong', contactPhone: '0900000000',
  }, 201);
  const path = '/claims/' + (await create()).id;
  const approved = await request('b', 'POST', path + '/accept');
  assert.equal(approved.contacts.claimant, '0900000000');
  await request('a', 'DELETE', lp, undefined, 409);
  await request('b', 'POST', path + '/confirm');
  await request('c', 'POST', path + '/reopen', undefined, 404);
  const failed = await request('a', 'POST', path + '/reopen');
  assert.deepEqual([failed.status, failed.handedOver, failed.received, failed.contacts], ['FAILED', false, false, undefined]);
  assert.ok(!JSON.stringify(await request('b', 'GET', path)).includes('0900000000'));
  await request('b', 'POST', path + '/confirm', undefined, 409);
  const next = '/claims/' + (await create()).id;
  await request('b', 'POST', next + '/reject');
  assert.equal((await request('a', 'GET', next)).status, 'REJECTED');
  const pending = await create();
  assert.equal((await request('a', 'POST', lp + '/close')).status, 'CLOSED');
  assert.equal((await request('b', 'GET', '/claims/' + pending.id)).status, 'REJECTED');
});

test('không duyệt hai món cho cùng một bài mất; giao dịch lỗi không cập nhật nửa chừng', async t => {
  const { request, db, item } = await setup(t);
  const other = await request('c', 'POST', '/items', wallet, 201);
  const lost = await request('a', 'POST', '/lost-posts', report, 201);
  const claim = async id => '/claims/' + (await request('a', 'POST', '/items/' + id + '/claim',
    { note: 'Nâu', lostPostId: lost.id }, 201)).id;
  const first = await claim(item.id);
  const second = await claim(other.id);
  await request('b', 'POST', first + '/accept');
  await request('c', 'POST', second + '/accept', undefined, 409);
  await request('a', 'POST', first + '/confirm');

  // Simulate a stale record at the second update in the handover transaction.
  await db.query("UPDATE lost_reports SET status = 'CLOSED' WHERE id = $1", [lost.id]);
  await request('b', 'POST', first + '/confirm', undefined, 409);
  assert.equal((await request('b', 'GET', first)).handedOver, false);
  assert.equal((await request('b', 'GET', '/items/' + item.id)).status, 'OPEN');
  await db.query("UPDATE lost_reports SET status = 'SEARCHING' WHERE id = $1", [lost.id]);
  await request('b', 'POST', first + '/confirm');
  assert.equal((await request('a', 'GET', '/lost-posts/' + lost.id)).status, 'RECOVERED');
  assert.equal((await request('c', 'GET', second)).status, 'REJECTED');
});
