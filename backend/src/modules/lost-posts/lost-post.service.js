const { transaction } = require('../../db');
const { requireThat, fields, text } = require('../../validation');
const { getLost, createLost } = require('./lost-post.repository');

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
    } else if (['privateDescription', 'color', 'imageUri'].includes(key) && value === '') {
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
  return changes;
}

function lostService(db) {
  function get(owner, id) {
    const post = getLost(db, owner, id);
    requireThat(post, 404, 'Không tìm thấy bài mất.');
    return post;
  }

  function editablePost(owner, id) {
    const post = get(owner, id);
    const active = db.prepare("SELECT 1 FROM claims WHERE lostPostId = ? AND status = 'ACCEPTED'").get(id);
    requireThat(post.status === 'SEARCHING' && !active, 409, 'Bài đã đóng hoặc đang bàn giao.');
    return post;
  }

  function closeOrRemove(owner, id, status) {
    return transaction(db, () => {
      editablePost(owner, id);
      db.prepare("UPDATE claims SET status = 'REJECTED' WHERE lostPostId = ? AND status = 'PENDING'").run(id);
      db.prepare('UPDATE lostPosts SET status = ? WHERE id = ?').run(status, id);
      if (status === 'CLOSED') return get(owner, id);
    });
  }

  return {
    get,
    create: (owner, input) => createLost(db, owner, values(input)),
    update(owner, id, input) {
      return transaction(db, () => {
        const changes = values(input, editablePost(owner, id));
        db.prepare('UPDATE lostPosts SET payload = json_patch(payload, ?) WHERE id = ?')
          .run(JSON.stringify(changes), id);
        return get(owner, id);
      });
    },
    close: (owner, id) => closeOrRemove(owner, id, 'CLOSED'),
    remove: (owner, id) => closeOrRemove(owner, id, 'DELETED'),
  };
}

module.exports = { lostService };
