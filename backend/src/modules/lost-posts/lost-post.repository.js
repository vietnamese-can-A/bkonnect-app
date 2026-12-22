const { categories, campuses } = require('../../items');
const { isId } = require('../../validation');

const nameOf = (options, code) => options.find(option => option.code === code)?.name;

function unpack(row) {
  const campus = nameOf(campuses, row.campus_code);
  const building = row.building_name ?? undefined;
  return {
    id: row.id, ownerId: row.owner_id, status: row.status, createdAt: row.created_at.toISOString(),
    itemName: row.item_name, category: nameOf(categories, row.category_code), color: row.color,
    privateDescription: row.private_description, campus, building,
    lostAt: row.lost_at.toISOString(), lostUntil: row.lost_until?.toISOString(),
    imageUri: row.image_url ?? undefined,
    possibleLocations: row.possible_locations.length ? row.possible_locations : [campus, building].filter(Boolean),
  };
}

async function listLost(db, ownerId) {
  const { rows } = await db.query(`
    SELECT * FROM lost_reports
    WHERE owner_id = $1 AND status <> 'DELETED'
    ORDER BY created_at DESC, id
  `, [ownerId]);
  return rows.map(unpack);
}

// Pass { lock: true } inside a transaction that decides something based on this report.
async function getLost(db, ownerId, id, { lock = false } = {}) {
  if (!isId(id)) return null;
  const { rows: [row] } = await db.query(`
    SELECT * FROM lost_reports
    WHERE id = $1 AND owner_id = $2 AND status <> 'DELETED'
  ` + (lock ? ' FOR UPDATE' : ''), [id, ownerId]);
  return row ? unpack(row) : null;
}

const columns = ['item_name', 'category_code', 'color', 'private_description', 'possible_locations',
  'campus_code', 'building_name', 'lost_at', 'lost_until', 'image_url'];

async function createLost(db, ownerId, data) {
  const { rows: [row] } = await db.query(`
    INSERT INTO lost_reports (owner_id, ${columns.join(', ')})
    VALUES ($1, ${columns.map((_, i) => '$' + (i + 2)).join(', ')}) RETURNING *
  `, [ownerId, ...columns.map(column => data[column])]);
  return unpack(row);
}

async function updateLost(db, id, data) {
  const changed = columns.filter(column => data[column] !== undefined);
  const { rows: [row] } = await db.query(`
    UPDATE lost_reports SET ${changed.map((column, i) => column + ' = $' + (i + 2)).join(', ')}
    WHERE id = $1 RETURNING *
  `, [id, ...changed.map(column => data[column])]);
  return unpack(row);
}

module.exports = { listLost, getLost, createLost, updateLost };
