const { randomUUID } = require('node:crypto');
const { transaction } = require('./db');
const { fields, requireThat, text } = require('./validation');

const categories = [
  { code: 'WALLET_BAG', name: 'Ví & Ba lô', icon: 'briefcase', aliases: ['Ví', 'Ví da', 'Ba lô'] },
  { code: 'EQUIPMENT', name: 'Thiết bị điện tử', icon: 'laptop', aliases: ['Điện tử', 'Thiết bị', 'Máy tính'] },
  { code: 'DOCUMENT', name: 'Thẻ sinh viên', icon: 'file-text', aliases: ['Giấy tờ / Thẻ', 'Giấy tờ'] },
  { code: 'KEY', name: 'Chìa khóa & Thẻ', icon: 'key', aliases: ['Chìa khóa'] },
  { code: 'BOOK', name: 'Sách vở & Dụng cụ', icon: 'book', aliases: ['Sách & Ghi chú', 'Sách vở'] },
  { code: 'OTHER', name: 'Khác', icon: 'box', aliases: [] },
];
const campuses = [
  { code: 'LTK', name: 'Cơ sở 1 (Lý Thường Kiệt)', aliases: ['Cơ sở 1', 'Lý Thường Kiệt'],
    buildings: { a1: 'Tòa A1', a4: 'Tòa A4', a5: 'Hội trường A5', b1: 'Tòa B1', b4: 'Tòa B4',
      c5: 'Tòa C5', c6: 'Căn tin C6', h6: 'Tòa H6', lib: 'Thư viện' } },
  { code: 'DA', name: 'Cơ sở 2 (Dĩ An)', aliases: ['Cơ sở 2', 'Dĩ An'],
    buildings: { h1: 'Tòa H1', h2: 'Tòa H2', h3: 'Tòa H3', h6: 'Tòa H6', lib: 'Thư viện',
      canteen: 'Căn tin', dorm: 'Ký túc xá' } },
];
const custody = {
  KEEPING_BY_SELF: 'Tôi đang tự giữ',
  KEEPING_BY_SECURITY: 'Đã gửi tại Bàn Bảo vệ',
  KEEPING_BY_YOUTH_UNION: 'Đã nộp Văn phòng Đoàn - Hội',
};
const master = {
  categories: categories.map(({ code, name, icon }) => ({ code, name, icon })),
  campuses: campuses.map(({ code, name, buildings }) => ({ code, name,
    buildings: Object.entries(buildings).map(([key, label]) => ({ id: 'bld_' + key, name: label })),
  })),
  holdingStatuses: Object.entries(custody).map(([code, name]) => ({ code, name })),
};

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
function buildingFor(campus, value) {
  const key = normalize(value).replace(/^bld /, '');
  const list = campus ? [campus] : campuses;
  for (const site of list) {
    for (const [id, name] of Object.entries(site.buildings)) {
      if (key === id || key === normalize(name) || key.startsWith(normalize(name) + ' khoa ')) {
        return { buildingId: 'bld_' + id, building: name };
      }
    }
  }
  // A building not yet listed can be specified by a human-readable name.
  requireThat(!/^bld_/i.test(value), 400, 'Mã tòa nhà không thuộc cơ sở.');
  return { buildingId: value, building: value };
}
const editable = ['title', 'description', 'color', 'foundAt', 'categoryCode', 'category', 'campusCode',
  'campus', 'buildingId', 'building', 'room', 'specificLocation', 'holdingStatus', 'custody', 'imageUrl', 'imageUri'];

function validate(input, previous = {}) {
  fields(input, editable);
  requireThat(Object.keys(input).length, 400, 'Cần dữ liệu bài nhặt.');
  for (const [key, value] of Object.entries(input)) {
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
  const result = { title, color, description, foundAt, category: category.name, categoryCode: category.code,
    campus: campus.name, campusCode: campus.code, ...building, room, specificLocation: room, holdingStatus,
    holdingStatusText: custody[holdingStatus], custody: custody[holdingStatus], imageUrl, imageUri: imageUrl };
  // Normalize on each write so searches do not have to load the entire feed into JS.
  result.searchText = normalize([title, description, building.building, room, color, category.name].join(' '));
  return result;
}

function toItem({ payload, ...row }) {
  const data = JSON.parse(payload);
  delete data.searchText;
  return { ...data, ...row, itemId: row.id };
}
function listFound(db, finderId) {
  return db.prepare("SELECT * FROM items WHERE finderId=? AND status!='DELETED' ORDER BY createdAt DESC, rowid DESC")
    .all(finderId).map(toItem);
}
// An accepted claim reserves the item until both parties confirm or either party reopens.
const available = `status='OPEN' AND NOT EXISTS (
  SELECT 1 FROM claims WHERE foundPostId=items.id AND status='ACCEPTED'
)`;
function listOpen(db) {
  return db.prepare('SELECT * FROM items WHERE ' + available + ' ORDER BY createdAt DESC, rowid DESC')
    .all().map(toItem);
}
function feed(db, query) {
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
  if (campus) {
    requireThat(site, 400, 'Cơ sở không hợp lệ.');
    where.push("json_extract(payload, '$.campusCode') = ?");
    args.push(site.code);
  }
  if (category) {
    const code = categoryCodeFor(category);
    requireThat(code, 400, 'Danh mục không hợp lệ.');
    where.push("json_extract(payload, '$.categoryCode') = ?");
    args.push(code);
  }
  if (building) {
    where.push("json_extract(payload, '$.buildingId') = ?");
    args.push(buildingFor(site, building).buildingId);
  }
  if (search) {
    where.push("instr(json_extract(payload, '$.searchText'), ?) > 0");
    args.push(search);
  }
  const from = ' FROM items WHERE ' + where.join(' AND ');
  const totalItems = db.prepare('SELECT count(*) AS total' + from).get(...args).total;
  const currentPage = Number(page);
  const totalPages = Math.ceil(totalItems / Number(limit));
  const order = query.sort === 'oldest' ? 'createdAt ASC, rowid ASC' : 'createdAt DESC, rowid DESC';
  const items = db.prepare('SELECT *' + from + ' ORDER BY ' + order + ' LIMIT ? OFFSET ?')
    .all(...args, Number(limit), (currentPage - 1) * Number(limit)).map(toItem);
  return { items, pagination: { currentPage, totalPages, totalItems, hasNextPage: currentPage < totalPages } };
}

function installItems(api, db) {
  function get(id) {
    const row = db.prepare("SELECT * FROM items WHERE id=? AND status!='DELETED'").get(id);
    requireThat(row, 404, 'Không tìm thấy bài nhặt.');
    return toItem(row);
  }
  function mutate(req, action) {
    return transaction(db, () => {
      const item = get(req.params.id);
      requireThat(item.finderId === req.user.id, 403, 'Chỉ người nhặt được sửa bài.');
      const held = db.prepare("SELECT 1 FROM claims WHERE foundPostId=? AND status='ACCEPTED'").get(item.id);
      requireThat(item.status === 'OPEN' && !held, 409, 'Bài đang bàn giao hoặc đã đóng.');
      if (action === 'edit') {
        const payload = validate(req.body, item);
        db.prepare('UPDATE items SET payload=? WHERE id=?').run(JSON.stringify(payload), item.id);
      } else {
        db.prepare("UPDATE claims SET status='REJECTED' WHERE foundPostId=? AND status='PENDING'").run(item.id);
        db.prepare('UPDATE items SET status=? WHERE id=?').run(action, item.id);
      }
      if (action !== 'DELETED') return get(item.id);
    });
  }
  const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
  api.get('/master-data', (req, res) => ok(res, master));
  api.get('/items/feed', (req, res) => ok(res, feed(db, req.query)));
  api.get('/items/:id', (req, res) => {
    const item = get(req.params.id);
    const finder = db.prepare('SELECT fullName, studentId FROM users WHERE id=?').get(item.finderId);
    item.finder = { userId: item.finderId, fullName: finder.fullName,
      maskedStudentId: finder.studentId.slice(0, 3) + '****' };
    ok(res, item);
  });
  api.post('/items', (req, res) => {
    const id = randomUUID();
    const payload = validate(req.body);
    db.prepare("INSERT INTO items (id, finderId, status, createdAt, payload) VALUES (?, ?, 'OPEN', ?, ?)")
      .run(id, req.user.id, new Date().toISOString(), JSON.stringify(payload));
    ok(res, get(id), 201);
  });
  api.patch('/items/:id', (req, res) => ok(res, mutate(req, 'edit')));
  api.post('/items/:id/close', (req, res) => ok(res, mutate(req, 'CLOSED')));
  api.delete('/items/:id', (req, res) => {
    mutate(req, 'DELETED');
    res.sendStatus(204);
  });
}

module.exports = { installItems, listFound, listOpen, categoryCodeFor, toItem };
