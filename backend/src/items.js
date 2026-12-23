const { transaction } = require('./transaction');
const { fields, requireThat, text, isId } = require('./validation');

const categories = [
  { code: 'WALLET_BAG', name: 'Ví & Ba lô', icon: 'briefcase', aliases: ['Ví', 'Ví da', 'Ba lô'] },
  { code: 'EQUIPMENT', name: 'Thiết bị điện tử', icon: 'laptop', aliases: ['Điện tử', 'Thiết bị', 'Máy tính'] },
  { code: 'DOCUMENT', name: 'Thẻ sinh viên', icon: 'file-text', aliases: ['Giấy tờ / Thẻ', 'Giấy tờ'] },
  { code: 'KEY', name: 'Chìa khóa & Thẻ', icon: 'key', aliases: ['Chìa khóa'] },
  { code: 'BOOK', name: 'Sách vở & Dụng cụ', icon: 'book', aliases: ['Sách & Ghi chú', 'Sách vở'] },
  { code: 'OTHER', name: 'Khác', icon: 'box', aliases: [] },
];
// Codes and building IDs must exist in the tables filled by db/migrations.
const campuses = [
  { code: 'LTK', name: 'Cơ sở 1 (Lý Thường Kiệt)', aliases: ['Cơ sở 1', 'Lý Thường Kiệt'],
    buildings: { a1: 'Tòa A1', a4: 'Tòa A4', a5: 'Hội trường A5', b1: 'Tòa B1', b4: 'Tòa B4',
      c5: 'Tòa C5', c6: 'Căn tin C6', h6: 'Tòa H6', lib: 'Thư viện' } },
  { code: 'DA', name: 'Cơ sở 2 (Dĩ An)', aliases: ['Cơ sở 2', 'Dĩ An'],
    buildings: { h1: 'Tòa H1', h2: 'Tòa H2', h3: 'Tòa H3', h6: 'Tòa H6', lib: 'Thư viện',
      canteen: 'Căn tin', dorm: 'Ký túc xá' },
    // Names that LTK also uses, or that 002_master_data.sql prefixes with the campus.
    ids: { h6: 'bld_da_h6', lib: 'bld_da_lib', canteen: 'bld_da_canteen', dorm: 'bld_da_dorm' } },
];
const idOf = (site, key) => site.ids?.[key] ?? 'bld_' + key;
const custody = {
  KEEPING_BY_SELF: 'Tôi đang tự giữ',
  KEEPING_BY_SECURITY: 'Đã gửi tại Bàn Bảo vệ',
  KEEPING_BY_YOUTH_UNION: 'Đã nộp Văn phòng Đoàn - Hội',
};
const master = {
  categories: categories.map(({ code, name, icon }) => ({ code, name, icon })),
  campuses: campuses.map(site => ({ code: site.code, name: site.name,
    buildings: Object.entries(site.buildings).map(([key, label]) => ({ id: idOf(site, key), name: label })),
  })),
  holdingStatuses: Object.entries(custody).map(([code, name]) => ({ code, name })),
};

// Details the finder may keep secret, with the response keys each one covers.
const secretKeys = {
  category: ['category', 'categoryCode'],
  color: ['color'],
  campus: ['campus', 'campusCode'],
  building: ['building', 'buildingId'],
  room: ['room', 'specificLocation'],
  foundAt: ['foundAt'],
  holdingStatus: ['holdingStatus', 'holdingStatusText', 'custody'],
  image: ['imageUrl', 'imageUri'],
};
// A claimant describes these. Nobody but the finder can know who keeps the item or what the photo shows.
const questionsFor = secretFields => secretFields.filter(field => !['holdingStatus', 'image'].includes(field));

function normalize(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
function lookup(options, value) {
  const key = normalize(value);
  return options.find(option => [option.code, option.name, ...option.aliases]
    .some(label => normalize(label) === key));
}
function categoryCodeFor(value) {
  return typeof value === 'string' ? lookup(categories, value)?.code : undefined;
}
function listedBuildings(sites, value) {
  const wanted = normalize(value);
  const key = wanted.replace(/^bld /, '');
  return sites.flatMap(site => Object.entries(site.buildings)
    .filter(([id, name]) => key === id || wanted === normalize(idOf(site, id)) || key === normalize(name) ||
      key.startsWith(normalize(name) + ' khoa '))
    .map(([id, building]) => ({ buildingId: idOf(site, id), building })));
}
function buildingFor(campus, value) {
  const [listed] = listedBuildings([campus], value);
  if (listed) return listed;
  // A building not yet listed can be specified by a human-readable name.
  requireThat(!/^bld_/i.test(value), 400, 'Mã tòa nhà không thuộc cơ sở.');
  return { buildingId: value, building: value };
}
const editable = ['title', 'description', 'color', 'foundAt', 'categoryCode', 'category', 'campusCode',
  'campus', 'buildingId', 'building', 'room', 'specificLocation', 'holdingStatus', 'custody', 'imageUrl', 'imageUri'];

function validate(input, previous = {}) {
  fields(input, [...editable, 'secretFields', 'secretDescription']);
  requireThat(Object.keys(input).length, 400, 'Cần dữ liệu bài nhặt.');
  const { secretFields: requested = previous.secretFields ?? [], ...texts } = input;
  requireThat(Array.isArray(requested) && requested.every(field => typeof field === 'string' && Object.hasOwn(secretKeys, field)),
    400, 'Danh sách thông tin bí mật không hợp lệ.');
  for (const [key, value] of Object.entries(texts)) {
    requireThat(typeof value === 'string' && value.length <= 2000, 400, 'Giá trị không hợp lệ: ' + key);
  }
  const title = text(input.title ?? previous.title, 'title');
  const category = lookup(categories, text(input.categoryCode ?? input.category ?? previous.categoryCode, 'categoryCode'));
  const campus = lookup(campuses, text(input.campusCode ?? input.campus ?? previous.campusCode, 'campusCode'));
  requireThat(category && campus, 400, 'Danh mục hoặc cơ sở không hợp lệ.');
  const building = buildingFor(campus, text(input.buildingId ?? input.building ?? previous.buildingId, 'buildingId'));
  const room = text(input.room ?? input.specificLocation ?? previous.room, 'room');
  const holdingStatus = input.holdingStatus ?? (input.custody !== undefined
    ? Object.keys(custody).find(code => custody[code] === input.custody)
    : previous.holdingStatus);
  requireThat(Object.hasOwn(custody, holdingStatus), 400, 'Nơi giữ đồ không hợp lệ.');
  const imageUrl = (input.imageUrl ?? input.imageUri ?? previous.imageUrl ?? '').trim();
  if (imageUrl) {
    const url = URL.parse(imageUrl);
    requireThat(url && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password,
      400, 'Ảnh cần URL HTTP(S).');
  }
  const foundAt = input.foundAt ?? previous.foundAt ?? new Date().toISOString();
  requireThat(Number.isFinite(Date.parse(foundAt)), 400, 'Thời điểm nhặt không hợp lệ.');
  const color = (input.color ?? previous.color ?? '').trim();
  const description = (input.description ?? previous.description ?? '').trim();
  const secret = new Set(requested);
  // Most buildings exist on one campus only, so a public building would give the campus away.
  if (secret.has('campus')) secret.add('building');
  // An empty detail has nothing to hide or to ask about.
  if (!color) secret.delete('color');
  if (!imageUrl) secret.delete('image');
  const open = (field, value) => secret.has(field) ? '' : value;
  const listed = building.buildingId.startsWith('bld_');
  const result = {
    title, color, description, room,
    category_code: category.code,
    campus_code: campus.code,
    building_id: listed ? building.buildingId : null,
    building_name: listed ? null : building.building,
    found_at: new Date(foundAt).toISOString(),
    image_url: imageUrl || null,
    holding_status: holdingStatus,
    secret_fields: Object.keys(secretKeys).filter(field => secret.has(field)),
    secret_description: (input.secretDescription ?? previous.secretDescription ?? '').trim(),
  };
  // Normalize on each write so searches do not have to load the entire feed into JS.
  // Secret details stay out, or a search could be used to guess them.
  result.search_text = normalize([title, description, open('building', building.building), open('room', room),
    open('color', color), open('category', category.name)].join(' '));
  return result;
}

// The whole post. Only for its finder and for the claimant the finder accepted.
function toItem(row) {
  const category = categories.find(option => option.code === row.category_code);
  const campus = campuses.find(option => option.code === row.campus_code);
  const building = row.building_name ?? listedBuildings([campus], row.building_id)[0]?.building ?? row.building_id;
  const imageUrl = row.image_url ?? '';
  const holdingStatusText = custody[row.holding_status];
  return {
    id: row.id, itemId: row.id, finderId: row.finder_id, status: row.status, createdAt: row.created_at.toISOString(),
    title: row.title, color: row.color, description: row.description, foundAt: row.found_at.toISOString(),
    category: category.name, categoryCode: category.code, campus: campus.name, campusCode: campus.code,
    buildingId: row.building_id ?? building, building, room: row.room, specificLocation: row.room,
    holdingStatus: row.holding_status, holdingStatusText, custody: holdingStatusText, imageUrl, imageUri: imageUrl,
    secretFields: row.secret_fields, questions: questionsFor(row.secret_fields),
    hasSecretDescription: row.secret_description !== '', secretDescription: row.secret_description,
  };
}
// What everyone else sees: which details are secret, never their values.
function toPublicItem(row) {
  const item = toItem(row);
  delete item.secretDescription;
  for (const key of item.secretFields.flatMap(field => secretKeys[field])) item[key] = '';
  return item;
}
async function listFound(db, finderId) {
  const { rows } = await db.query(`SELECT * FROM found_posts WHERE finder_id = $1 AND status <> 'DELETED'
    ORDER BY created_at DESC, id`, [finderId]);
  return rows.map(toItem);
}
// An accepted claim reserves the item until both parties confirm or either party reopens.
const available = `status = 'OPEN' AND NOT EXISTS (
  SELECT 1 FROM claims WHERE found_post_id = found_posts.id AND status = 'ACCEPTED'
)`;
async function listOpen(db) {
  const { rows } = await db.query('SELECT * FROM found_posts WHERE ' + available + ' ORDER BY created_at DESC, id');
  return rows.map(toPublicItem);
}
async function feed(db, query) {
  function filter(key) {
    const value = query[key];
    if (value === undefined || value === '') return '';
    const clean = text(value, key);
    return ['tat ca', 'tat ca co so'].includes(normalize(clean)) ? '' : clean;
  }
  const { page = '1', limit = '10' } = query;
  requireThat([page, limit].every(v => typeof v === 'string' && /^[1-9]\d{0,6}$/.test(v)) && Number(limit) <= 100,
    400, 'page phải dương và limit từ 1 đến 100.');
  const campus = filter('campus');
  const category = filter('category');
  const building = filter('building');
  const search = normalize(filter('search') || filter('q'));
  const site = campus ? lookup(campuses, campus) : null;
  const where = [available];
  const args = [];
  const param = value => '$' + args.push(value);
  // Filtering by a secret detail must not reveal it, so those posts drop out.
  const isPublic = field => 'NOT secret_fields @> ARRAY[' + param(field) + ']';
  if (campus) {
    requireThat(site, 400, 'Cơ sở không hợp lệ.');
    where.push('campus_code = ' + param(site.code), isPublic('campus'));
  }
  if (category) {
    const code = categoryCodeFor(category);
    requireThat(code, 400, 'Danh mục không hợp lệ.');
    where.push('category_code = ' + param(code), isPublic('category'));
  }
  if (building) {
    const listed = listedBuildings(site ? [site] : campuses, building).map(row => row.buildingId);
    requireThat(listed.length || !/^bld_/i.test(building), 400, 'Mã tòa nhà không thuộc cơ sở.');
    where.push(listed.length ? 'building_id = ANY(' + param(listed) + ')' : 'building_name = ' + param(building),
      isPublic('building'));
  }
  if (search) where.push('strpos(search_text, ' + param(search) + ') > 0');
  const from = ' FROM found_posts WHERE ' + where.join(' AND ');
  const { rows: [{ total: totalItems }] } = await db.query('SELECT count(*)::int AS total' + from, args);
  const currentPage = Number(page);
  const totalPages = Math.ceil(totalItems / Number(limit));
  const order = query.sort === 'oldest' ? 'created_at ASC, id' : 'created_at DESC, id';
  const { rows } = await db.query('SELECT *' + from + ' ORDER BY ' + order + ' LIMIT ' + param(Number(limit)) +
    ' OFFSET ' + param((currentPage - 1) * Number(limit)), args);
  const items = rows.map(toPublicItem);
  return { items, pagination: { currentPage, totalPages, totalItems, hasNextPage: currentPage < totalPages } };
}

function installItems(api, db) {
  async function find(client, id, lock = '') {
    const { rows: [row] } = isId(id)
      ? await client.query("SELECT * FROM found_posts WHERE id = $1 AND status <> 'DELETED'" + lock, [id])
      : { rows: [] };
    requireThat(row, 404, 'Không tìm thấy bài nhặt.');
    return row;
  }
  const get = async (client, id, lock) => toItem(await find(client, id, lock));
  function mutate(req, action) {
    return transaction(db, async client => {
      const item = await get(client, req.params.id, ' FOR UPDATE');
      requireThat(item.finderId === req.user.id, 403, 'Chỉ người nhặt được sửa bài.');
      const held = await client.query("SELECT 1 FROM claims WHERE found_post_id = $1 AND status = 'ACCEPTED'", [item.id]);
      requireThat(item.status === 'OPEN' && !held.rowCount, 409, 'Bài đang bàn giao hoặc đã đóng.');
      if (action === 'edit') {
        const entries = Object.entries(validate(req.body, item));
        const set = entries.map(([column], i) => column + ' = $' + (i + 2)).join(', ');
        await client.query('UPDATE found_posts SET ' + set + ' WHERE id = $1',
          [item.id, ...entries.map(([, value]) => value)]);
      } else {
        await client.query(`UPDATE claims SET status = 'REJECTED'
          WHERE found_post_id = $1 AND status = 'PENDING'`, [item.id]);
        await client.query('UPDATE found_posts SET status = $1 WHERE id = $2', [action, item.id]);
      }
      if (action !== 'DELETED') return get(client, item.id);
    });
  }
  const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
  api.get('/master-data', (req, res) => ok(res, master));
  api.get('/items/feed', async (req, res) => ok(res, await feed(db, req.query)));
  api.get('/items/:id', async (req, res) => {
    const row = await find(db, req.params.id);
    const { rowCount: trusted } = await db.query(`SELECT 1 FROM claims
      WHERE found_post_id = $1 AND claimant_id = $2 AND status IN ('ACCEPTED','COMPLETED')`, [row.id, req.user.id]);
    const item = row.finder_id === req.user.id || trusted ? toItem(row) : toPublicItem(row);
    const { rows: [finder] } = await db.query('SELECT full_name, student_id FROM users WHERE id = $1', [item.finderId]);
    item.finder = { userId: item.finderId, fullName: finder.full_name,
      maskedStudentId: finder.student_id.slice(0, 3) + '****' };
    ok(res, item);
  });
  api.post('/items', async (req, res) => {
    const entries = Object.entries({ finder_id: req.user.id, ...validate(req.body) });
    const { rows: [row] } = await db.query('INSERT INTO found_posts (' + entries.map(([column]) => column).join(', ') +
      ') VALUES (' + entries.map((_, i) => '$' + (i + 1)).join(', ') + ') RETURNING *', entries.map(([, value]) => value));
    ok(res, toItem(row), 201);
  });
  api.patch('/items/:id', async (req, res) => ok(res, await mutate(req, 'edit')));
  api.post('/items/:id/close', async (req, res) => ok(res, await mutate(req, 'CLOSED')));
  api.delete('/items/:id', async (req, res) => {
    await mutate(req, 'DELETED');
    res.sendStatus(204);
  });
}

module.exports = { installItems, listFound, listOpen, toItem, questionsFor, custody, categoryCodeFor, lookup, categories, campuses, master };
