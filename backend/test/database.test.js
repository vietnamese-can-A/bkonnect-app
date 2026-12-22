const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./helpers');
const { categories, master } = require('../src/items');

const found = {
  title: 'Ô xanh', categoryCode: 'OTHER', campusCode: 'DA', buildingId: 'H6',
  room: '101', holdingStatus: 'KEEPING_BY_SELF',
};

test('every category, campus and building in the API exists in PostgreSQL', async t => {
  const { db } = await fixture(t);
  const ids = async sql => (await db.query(sql)).rows.map(row => row.id).sort();
  assert.deepEqual(await ids('SELECT code AS id FROM categories'), categories.map(c => c.code).sort());
  assert.deepEqual(await ids("SELECT campus_code || '/' || id AS id FROM buildings"),
    master.campuses.flatMap(c => c.buildings.map(b => c.code + '/' + b.id)).sort());
});

test('H6 differs by campus, old building IDs still work and unlisted buildings are accepted', async t => {
  const { call, signup } = await fixture(t);
  const { accessToken } = await signup(1);
  const post = body => call('POST', '/items', { ...found, ...body }, accessToken, 201);
  const da = await post({});
  assert.deepEqual([da.buildingId, da.building], ['bld_da_h6', 'Tòa H6']);
  assert.equal((await post({ buildingId: 'bld_h6' })).buildingId, 'bld_da_h6');
  assert.equal((await post({ campusCode: 'LTK' })).buildingId, 'bld_h6');
  const other = await post({ buildingId: 'Nhà xe mới' });
  assert.deepEqual([other.buildingId, other.building], ['Nhà xe mới', 'Nhà xe mới']);
  await call('POST', '/items', { ...found, buildingId: 'bld_a5' }, accessToken, 400);
  const count = async query => (await call('GET', '/items/feed?' + new URLSearchParams(query), undefined, accessToken)).items.length;
  assert.equal(await count({ building: 'H6' }), 3);
  assert.equal(await count({ building: 'H6', campus: 'DA' }), 2);
  assert.equal(await count({ building: 'Nhà xe mới' }), 1);
  assert.equal(await count({ q: 'nha xe' }), 1);
  assert.equal((await call('PATCH', '/items/' + other.id, { room: 'B2' }, accessToken)).building, 'Nhà xe mới');
});

test('a lost report keeps its time range, campus and building when only one field changes', async t => {
  const { call, signup } = await fixture(t);
  const { accessToken } = await signup(1);
  const lost = await call('POST', '/lost-posts', {
    itemName: 'Ô', category: 'Khác', campus: 'Cơ sở 2', building: 'Tòa H1',
    lostAt: '2026-12-01T08:00:00+07:00', lostUntil: '2026-12-01T10:00:00+07:00',
  }, accessToken, 201);
  assert.deepEqual(lost.possibleLocations, ['Cơ sở 2 (Dĩ An)', 'Tòa H1']);
  const changed = await call('PATCH', '/lost-posts/' + lost.id, { building: 'Tòa H2' }, accessToken);
  assert.deepEqual(changed, { ...lost, building: 'Tòa H2', possibleLocations: ['Cơ sở 2 (Dĩ An)', 'Tòa H2'] });
  assert.equal(changed.lostUntil, '2026-12-01T03:00:00.000Z');
});

test('malformed IDs are not found and text PostgreSQL cannot store is rejected', async t => {
  const { call, signup } = await fixture(t);
  const { accessToken } = await signup(1);
  for (const path of ['/items/abc', '/lost-posts/abc', '/claims/abc']) await call('GET', path, undefined, accessToken, 404);
  await call('POST', '/items/abc/claim', { note: 'x' }, accessToken, 404);
  await call('POST', '/items', { ...found, title: 'a\0b' }, accessToken, 400);
});

test('parallel requests rotate a session once', async t => {
  const { call, signup, base } = await fixture(t);
  const { refreshToken } = await signup(1);
  const responses = await Promise.all(Array.from({ length: 5 }, () => fetch(base + '/auth/refresh-token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }),
  })));
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 401, 401, 401, 401]);
  const { data } = await responses.find(r => r.ok).json();
  await call('GET', '/auth/me', undefined, data.accessToken);
});

test('two handovers with crossed competing claims finish together', async t => {
  const { call, signup } = await fixture(t);
  const finder = (await signup(1)).accessToken;
  const owners = [(await signup(2)).accessToken, (await signup(3)).accessToken];
  for (let round = 0; round < 10; round++) {
    const items = [], reports = [];
    for (const owner of owners) {
      items.push(await call('POST', '/items', found, finder, 201));
      reports.push(await call('POST', '/lost-posts', {
        itemName: 'Ô', category: 'OTHER', possibleLocations: ['H6'], lostAt: '2026-12-01T00:00:00Z',
      }, owner, 201));
    }
    const claim = (i, j) => call('POST', '/items/' + items[j].id + '/claim',
      { lostPostId: reports[i].id, note: 'Dấu riêng' }, owners[i], 201);
    const main = [await claim(0, 0), await claim(1, 1)];
    const crossed = [await claim(0, 1), await claim(1, 0)];
    for (const { id } of main) {
      await call('POST', '/claims/' + id + '/accept', {}, finder);
      await call('POST', '/claims/' + id + '/confirm', {}, finder);
    }
    const done = await Promise.all(main.map(({ id }, i) => call('POST', '/claims/' + id + '/confirm', {}, owners[i])));
    assert.deepEqual(done.map(c => c.status), ['COMPLETED', 'COMPLETED']);
    for (const { id } of crossed) assert.equal((await call('GET', '/claims/' + id, undefined, finder)).status, 'REJECTED');
  }
});
