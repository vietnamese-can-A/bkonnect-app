// Run the built API over loopback. Data goes to a temporary PostgreSQL schema that is dropped at the end.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createApp } = require('../dist/app');
const { temporaryDatabase } = require('./temporary-database');

async function walkthrough(base) {
  async function request(path, token, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers, body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(path + ' ' + response.status + ' ' + result.message);
    return result.data;
  }
  const register = (name, id) => request('/auth/register', null, {
    fullName: name, studentId: id, email: 'demo' + id + '@hcmut.edu.vn', password: 'demo-only-' + id,
  });
  const { accessToken: owner } = await register('An', '2200001');
  const { accessToken: finder } = await register('Bình', '2200002');
  const lost = await request('/lost-posts', owner, {
    itemName: 'Ví da', category: 'Ví', color: 'Đen', possibleLocations: ['H1'],
    lostAt: '2026-12-02T08:00:00+07:00', privateDescription: 'Có một vé phim ở ngăn nhỏ.',
  });
  console.log('1. An báo mất ví ở H1 ->', lost.status);
  const item = await request('/items', finder, {
    title: 'Ví da', color: 'Đen', categoryCode: 'WALLET_BAG', campusCode: 'DA', buildingId: 'bld_h1',
    room: '101', holdingStatus: 'KEEPING_BY_SELF', foundAt: '2026-12-02T09:00:00+07:00',
  });
  console.log('2. Bình đăng tin nhặt được ví ->', item.status);
  const [match] = (await request('/user/activities', owner)).matches;
  assert.equal(match.foundPostId, item.id);
  console.log('3. An nhận gợi ý', match.score + '/10 -', match.reasons.join(', '));
  const claim = await request('/items/' + match.foundPostId + '/claim', owner, {
    lostPostId: lost.id, note: 'Ngăn nhỏ có một vé xem phim.',
  });
  const path = '/claims/' + claim.id;
  console.log('4. An gửi bằng chứng ->', claim.status);
  const accepted = await request(path + '/accept', finder, {});
  console.log('5. Bình đồng ý trả ->', accepted.status);
  const first = await request(path + '/confirm', finder, {});
  assert.equal(first.status, 'ACCEPTED');
  console.log('6. Bình xác nhận đã giao. Còn chờ An ->', first.status);
  const final = await request(path + '/confirm', owner, {});
  const foundPost = await request('/items/' + item.id, finder);
  const lostPost = await request('/lost-posts/' + lost.id, owner);
  assert.deepEqual([final.status, foundPost.status, lostPost.status], ['COMPLETED', 'RETURNED', 'RECOVERED']);
  console.log('7. An xác nhận đã nhận ->', final.status, '/', foundPost.status, '/', lostPost.status);
}

async function main() {
  const dataDir = mkdtempSync(join(tmpdir(), 'bkonnect-demo-'));
  let db, server;
  try {
    db = await temporaryDatabase();
    const app = createApp(db.pool, { dataDir, publicBaseUrl: 'http://127.0.0.1' });
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    await walkthrough('http://127.0.0.1:' + server.address().port + '/api/v1');
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    await db?.drop();
    rmSync(dataDir, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
