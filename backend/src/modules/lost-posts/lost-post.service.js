const { transaction } = require('../../transaction');
const { requireThat, fields, text } = require('../../validation');
const { categories, campuses, lookup } = require('../../items');
const { getLost, createLost, updateLost } = require('./lost-post.repository');

const editable = ['itemName', 'category', 'color', 'privateDescription', 'possibleLocations',
  'campus', 'building', 'lostAt', 'lostUntil', 'imageUri'];

function values(input, previous = {}) {
  fields(input, editable);
  requireThat(Object.keys(input).length, 400, 'Thiếu dữ liệu bài mất.');
  const changes = {};
  for (const [key, value] of Object.entries(input)) {
    if (key === 'possibleLocations') {
      requireThat(Array.isArray(value) && value.length <= 30, 400, 'Địa điểm phải là danh sách.');
      changes[key] = value.map(place => text(place, key));
    } else if (['privateDescription', 'color', 'imageUri', 'lostUntil'].includes(key) && value === '') {
      changes[key] = '';
    } else {
      changes[key] = text(value, key);
    }
  }

  const post = { ...previous, ...changes };
  for (const key of ['itemName', 'category', 'lostAt']) text(post[key], key);
  requireThat(post.possibleLocations?.length || (post.campus && post.building), 400, 'Cần địa điểm đã mất.');
  for (const date of [post.lostAt, post.lostUntil].filter(Boolean)) {
    requireThat(/^\d{4}-\d{2}-\d{2}T/.test(date) && Number.isFinite(Date.parse(date)), 400, 'Thời gian không hợp lệ.');
  }
  requireThat(!post.lostUntil || Date.parse(post.lostUntil) >= Date.parse(post.lostAt), 400, 'Khoảng thời gian bị đảo.');
  if (post.imageUri) {
    requireThat(URL.canParse(post.imageUri) && /^https?:\/\//i.test(post.imageUri), 400, 'Ảnh cần URL HTTP(S).');
  }
  const category = lookup(categories, post.category);
  const campus = post.campus && lookup(campuses, post.campus);
  requireThat(category && (campus || !post.campus), 400, 'Danh mục hoặc cơ sở không hợp lệ.');
  return {
    item_name: post.itemName,
    category_code: category.code,
    color: post.color ?? '',
    private_description: post.privateDescription ?? '',
    // undefined leaves the stored list as it is. An empty list means campus and building.
    possible_locations: changes.possibleLocations ?? (previous.id ? undefined : []),
    campus_code: campus?.code,
    building_name: post.building,
    lost_at: new Date(post.lostAt).toISOString(),
    lost_until: post.lostUntil ? new Date(post.lostUntil).toISOString() : null,
    image_url: post.imageUri || null,
  };
}

function lostService(db) {
  async function get(owner, id) {
    const post = await getLost(db, owner, id);
    requireThat(post, 404, 'Không tìm thấy bài mất.');
    return post;
  }

  async function editablePost(client, owner, id) {
    const post = await getLost(client, owner, id, { lock: true });
    requireThat(post, 404, 'Không tìm thấy bài mất.');
    const active = await client.query("SELECT 1 FROM claims WHERE lost_report_id = $1 AND status = 'ACCEPTED'", [id]);
    requireThat(post.status === 'SEARCHING' && !active.rowCount, 409, 'Bài đã đóng hoặc đang bàn giao.');
    return post;
  }

  function closeOrRemove(owner, id, status) {
    return transaction(db, async client => {
      const post = await editablePost(client, owner, id);
      await client.query("UPDATE claims SET status = 'REJECTED' WHERE lost_report_id = $1 AND status = 'PENDING'", [id]);
      await client.query('UPDATE lost_reports SET status = $1 WHERE id = $2', [status, id]);
      return { ...post, status };
    });
  }

  return {
    get,
    create: (owner, input) => createLost(db, owner, values(input)),
    update(owner, id, input) {
      return transaction(db, async client =>
        updateLost(client, id, values(input, await editablePost(client, owner, id))));
    },
    close: (owner, id) => closeOrRemove(owner, id, 'CLOSED'),
    remove: (owner, id) => closeOrRemove(owner, id, 'DELETED'),
  };
}

module.exports = { lostService };
