const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./helpers');

const money = {
  title: 'Tiền mặt', categoryCode: 'OTHER', campusCode: 'DA', buildingId: 'H6', room: 'Phòng 601',
  color: 'Xanh dương', description: 'Có giá trị', secretDescription: 'Năm triệu đồng',
  foundAt: '2026-12-02T01:30:00Z', holdingStatus: 'KEEPING_BY_SECURITY', imageUrl: 'https://photos.example.test/cash.png',
  secretFields: ['room', 'holdingStatus', 'image'],
};
const values = {
  category: ['Khác', 'OTHER'], color: [money.color], campus: ['Cơ sở 2 (Dĩ An)', '"DA"', 'bld_da_h6'],
  building: ['Tòa H6', 'bld_da_h6'], room: [money.room], foundAt: ['2026-12-02T01:30'],
  holdingStatus: [money.holdingStatus, 'Đã gửi tại Bàn Bảo vệ'], image: [money.imageUrl],
};
function hidden(data, secrets) {
  const json = JSON.stringify(data);
  for (const value of [...secrets.flatMap(field => values[field]), money.secretDescription]) {
    assert.ok(!json.includes(value), 'Lộ thông tin: ' + value);
  }
}
async function setup(t, post = money) {
  const f = await fixture(t);
  const tokens = {};
  for (const [i, name] of ['finder', 'b', 'c'].entries()) tokens[name] = (await f.signup(i + 1)).accessToken;
  const as = (name, method, path, body, status) => f.call(method, path, body, tokens[name], status);
  const item = await as('finder', 'POST', '/items', post, 201);
  return { as, item, path: '/items/' + item.id, db: f.db };
}

test('hai người cùng xin nhận: chỉ người nhặt so sánh được, chỉ người được chấp nhận thấy nơi giữ đồ', async t => {
  const { as, item, path } = await setup(t);
  const secrets = money.secretFields;
  assert.equal(item.secretDescription, money.secretDescription);
  const seen = await as('b', 'GET', path);
  hidden(seen, secrets);
  assert.deepEqual([seen.building, seen.description, seen.secretFields, seen.questions, seen.hasSecretDescription],
    ['Tòa H6', 'Có giá trị', secrets, ['room'], true]);
  hidden(await as('b', 'GET', '/items/feed'), secrets);

  const note = 'Tiền mệnh giá 500';
  await as('b', 'POST', path + '/claim', { note }, 400);
  await as('b', 'POST', path + '/claim', { note, answers: { room: '  ' } }, 400);
  await as('b', 'POST', path + '/claim', { note, answers: { room: '601', holdingStatus: 'Bảo vệ' } }, 400);
  await as('b', 'POST', path + '/claim', { note, answers: [] }, 400);
  const b = await as('b', 'POST', path + '/claim', { note, answers: { room: '601' } }, 201);
  const c = await as('c', 'POST', path + '/claim', { note: 'Không rõ', answers: { room: 'Tầng 1' } }, 201);
  hidden([b, c, await as('b', 'GET', path), await as('b', 'GET', '/user/activities')], secrets);
  assert.deepEqual((await as('finder', 'GET', '/claims')).map(claim => claim.answers.room).sort(), ['601', 'Tầng 1']);
  assert.ok(!JSON.stringify(await as('c', 'GET', '/user/activities')).includes('601'));

  assert.equal((await as('finder', 'POST', '/claims/' + b.id + '/accept')).status, 'ACCEPTED');
  assert.equal((await as('b', 'GET', '/claims/' + b.id)).custody, 'Đã gửi tại Bàn Bảo vệ');
  const full = await as('b', 'GET', path);
  assert.deepEqual([full.room, full.custody, full.secretDescription, full.imageUrl],
    [money.room, 'Đã gửi tại Bàn Bảo vệ', money.secretDescription, money.imageUrl]);
  hidden([await as('c', 'GET', path), await as('c', 'GET', '/claims'), await as('c', 'GET', '/user/activities')], secrets);

  await as('b', 'POST', '/claims/' + b.id + '/reopen');
  hidden([await as('b', 'GET', path), await as('b', 'GET', '/claims')], secrets);
});

test('mọi thông tin đều có thể giữ kín, không dò được qua tìm kiếm, bộ lọc hay gợi ý', async t => {
  const all = Object.keys(values);
  const { as, item, path } = await setup(t, { ...money, secretFields: all });
  assert.deepEqual(item.secretFields, all);
  const feed = async query => (await as('b', 'GET', '/items/feed?' + new URLSearchParams(query))).items.length;
  hidden([await as('b', 'GET', path), await as('b', 'GET', '/items/feed')], all);
  assert.equal(await feed({ q: 'tien mat' }), 1);
  for (const query of [{ q: 'H6' }, { q: '601' }, { q: 'xanh duong' }, { q: 'khac' }, { q: 'nam trieu' },
    { campus: 'DA' }, { building: 'H6' }, { category: 'OTHER' }]) {
    assert.equal(await feed(query), 0, JSON.stringify(query));
  }
  // An exact description of the item must not produce a suggestion that confirms the guess.
  await as('b', 'POST', '/lost-posts', { itemName: 'Tiền mặt', category: 'OTHER', color: money.color, campus: 'DA',
    building: 'Tòa H6', possibleLocations: ['Tòa H6', money.room], lostAt: '2026-12-02T00:30:00Z' }, 201);
  assert.deepEqual((await as('b', 'GET', '/user/activities')).matches, []);
  await as('finder', 'PATCH', path, { secretFields: ['room'] });
  const { matches, matchedFoundPosts } = await as('b', 'GET', '/user/activities');
  assert.equal(matches[0].score, 10);
  hidden([matches, matchedFoundPosts], ['room']);
  assert.equal(await feed({ building: 'H6', campus: 'DA', category: 'OTHER', q: 'h6' }), 1);
});

test('sửa bài giữ lựa chọn cũ, giấu cơ sở thì giấu cả tòa nhà, từ chối tên trường lạ', async t => {
  const { as, path } = await setup(t);
  for (const secretFields of [['title'], ['constructor'], 'room', [1]]) {
    await as('finder', 'PATCH', path, { secretFields }, 400);
  }
  const edited = await as('finder', 'PATCH', path, { title: 'Tiền' });
  assert.deepEqual([edited.secretFields, edited.secretDescription], [money.secretFields, money.secretDescription]);
  const campus = await as('finder', 'PATCH', path, { secretFields: ['campus', 'color'], color: '', secretDescription: '' });
  assert.deepEqual([campus.secretFields, campus.hasSecretDescription], [['campus', 'building'], false]);
  hidden(await as('b', 'GET', path), ['campus', 'building']);
  const open = await as('finder', 'PATCH', path, { secretFields: [] });
  assert.deepEqual(open.questions, []);
  assert.equal((await as('b', 'GET', path)).room, money.room);
  await as('b', 'POST', path + '/claim', { note: 'Không cần câu trả lời' }, 201);
});
