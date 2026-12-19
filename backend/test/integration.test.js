const { Buffer } = require('node:buffer');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./helpers');

test('matching between two accounts, private flags, persistence and completed handover', async t => {
  const f = await fixture(t);
  const { call, signup } = f;
  const { accessToken: owner } = await signup(1);
  const { accessToken: finder } = await signup(2);
  const item = await call('POST', '/items', {
    title: 'Ví da', campusCode: 'DA', buildingId: 'Tòa H1', room: '101',
    categoryCode: 'WALLET_BAG', holdingStatus: 'KEEPING_BY_SELF', foundAt: '2026-12-02T01:30:00Z',
  }, finder, 201);
  const lost = await call('POST', '/lost-posts', {
    itemName: 'Ví da', category: 'Ví', possibleLocations: ['H1'], privateDescription: 'Chi tiết bí mật',
    lostAt: '2026-12-02T00:30:00Z',
  }, owner, 201);
  const activities = token => call('GET', '/user/activities', undefined, token);
  const result = await activities(owner);
  const [match] = result.matches;
  assert.equal(match.score, 7);
  assert.equal(result.foundPosts.length, 0);
  assert.equal(result.matchedFoundPosts[0].id, item.id);
  assert.equal((await activities(finder)).lostReports.length, 0);
  await call('POST', '/matches/' + match.id + '/read', {}, finder, 404);
  await call('POST', '/matches/' + match.id + '/dismiss', {}, owner);
  await f.restart();
  const reloaded = await activities(owner);
  assert.equal(reloaded.matches[0].status, 'DISMISSED');
  assert.equal(reloaded.matches[0].isRead, true);
  assert.equal(reloaded.lostReports[0].privateDescription, 'Chi tiết bí mật');
  const claim = await call('POST', '/items/' + item.id + '/claim', {
    lostPostId: lost.id, note: 'Mô tả riêng',
  }, owner, 201);
  const path = '/claims/' + claim.id;
  await call('POST', path + '/accept', {}, finder);
  await call('POST', path + '/confirm', {}, finder);
  await f.restart();
  await call('POST', path + '/confirm', {}, owner);
  assert.equal((await activities(owner)).matches[0].status, 'COMPLETED');
  assert.equal((await activities(finder)).foundPosts[0].status, 'RETURNED');
});

test('a reservation hides the item and pauses matching until either participant reopens', async t => {
  const { call, signup } = await fixture(t);
  const { accessToken: owner } = await signup(1);
  const { accessToken: finder } = await signup(2);
  const { accessToken: other } = await signup(3);
  const post = {
    itemName: 'Ví da', category: 'Ví', possibleLocations: ['H1'], lostAt: '2026-12-02T00:00:00Z',
  };
  const lost = await call('POST', '/lost-posts', post, owner, 201);
  await call('POST', '/lost-posts', post, other, 201);
  const wallet = {
    title: 'Ví da', campusCode: 'DA', buildingId: 'H1', room: '101', categoryCode: 'WALLET_BAG',
    holdingStatus: 'KEEPING_BY_SELF', foundAt: '2026-12-02T01:30:00Z',
  };
  const item = await call('POST', '/items', wallet, finder, 201);
  const second = await call('POST', '/items', wallet, finder, 201);
  const claim = await call('POST', '/items/' + item.id + '/claim', {
    lostPostId: lost.id, note: 'Có dấu hiệu riêng',
  }, owner, 201);
  const activities = token => call('GET', '/user/activities', undefined, token);
  const feed = async () => (await call('GET', '/items/feed', undefined, other)).items.map(row => row.id);
  await call('POST', '/claims/' + claim.id + '/accept', {}, finder);
  assert.deepEqual(await feed(), [second.id]);
  assert.deepEqual((await activities(owner)).matches, []);
  assert.equal((await activities(owner)).claims[0].status, 'ACCEPTED');
  assert.deepEqual((await activities(other)).matches.map(row => row.foundPostId), [second.id]);
  await call('POST', '/claims/' + claim.id + '/reopen', {}, owner);
  assert.deepEqual(await feed(), [second.id, item.id]);
  assert.equal((await activities(owner)).matches.length, 2);
});

test('multipart image upload uses a generated public path, filters content and enforces size', async t => {
  const f = await fixture(t);
  const { accessToken } = await f.signup(1);
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  function form(buffer, mime = 'image/png') {
    const data = new FormData();
    data.append('file', new Blob([buffer], { type: mime }), 'photo.png');
    return data;
  }
  await f.call('POST', '/upload', form(image), undefined, 401);
  await f.call('POST', '/upload', form(Buffer.from('not an image')), accessToken, 415);
  await f.call('POST', '/upload', form(Buffer.alloc(10 * 1024 * 1024 + 1)), accessToken, 413);
  const { imageUrl, fileId } = await f.call('POST', '/upload', form(image), accessToken, 201);
  assert.equal(imageUrl, 'https://photos.example.test/uploads/' + fileId + '.png');
  await f.restart();
  const res = await fetch(new URL(new URL(imageUrl).pathname, f.base));
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), image);
});
