const { randomUUID } = require('node:crypto');

function unpack(row) {
  if (!row) return null;
  const { payload, ...metadata } = row;
  const data = JSON.parse(payload);
  return {
    color: '',
    privateDescription: '',
    ...data,
    ...metadata,
    possibleLocations: data.possibleLocations?.length
      ? data.possibleLocations
      : [data.campus, data.building].filter(Boolean),
  };
}

function listLost(db, ownerId) {
  return db.prepare(`
    SELECT * FROM lostPosts
    WHERE ownerId = ? AND status != 'DELETED'
    ORDER BY createdAt DESC, id
  `).all(ownerId).map(unpack);
}

function getLost(db, ownerId, id) {
  return unpack(db.prepare(`
    SELECT * FROM lostPosts
    WHERE id = ? AND ownerId = ? AND status != 'DELETED'
  `).get(id, ownerId));
}

function createLost(db, ownerId, data) {
  const id = randomUUID();
  db.prepare(`
    INSERT INTO lostPosts (id, ownerId, status, createdAt, payload)
    VALUES (?, ?, 'SEARCHING', ?, ?)
  `).run(id, ownerId, new Date().toISOString(), JSON.stringify(data));
  return getLost(db, ownerId, id);
}

module.exports = { listLost, getLost, createLost };
