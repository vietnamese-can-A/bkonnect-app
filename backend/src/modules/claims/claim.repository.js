const { requireThat } = require('../../validation');

// Apply participant visibility in SQL and project contacts only after the finder has accepted.
const visibleClaims = `
  SELECT c.id, c.foundPostId, c.lostPostId, c.claimantId, c.finderId, c.note,
         c.status, c.handedOver, c.received, c.createdAt, json_extract(i.payload,'$.title') AS itemTitle,
         CASE WHEN c.status IN ('ACCEPTED','COMPLETED')
           THEN coalesce(c.contactPhone, claimant.email) END AS claimantContact,
         CASE WHEN c.status IN ('ACCEPTED','COMPLETED') THEN finder.email END AS finderContact
  FROM claims c
  JOIN items i ON i.id = c.foundPostId
  JOIN users claimant ON claimant.id = c.claimantId
  JOIN users finder ON finder.id = c.finderId
  WHERE (c.claimantId = ? OR c.finderId = ?)
`;

function view({ claimantContact, finderContact, handedOver, received, ...claim }) {
  if (finderContact) claim.contacts = { claimant: claimantContact, finder: finderContact };
  return { ...claim, handedOver: Boolean(handedOver), received: Boolean(received) };
}

function listClaims(db, userId) {
  return db.prepare(visibleClaims + ' ORDER BY c.createdAt DESC, c.id')
    .all(userId, userId).map(view);
}

function getClaim(db, userId, id) {
  const row = db.prepare(visibleClaims + ' AND c.id = ?').get(userId, userId, id);
  requireThat(row, 404, 'Không tìm thấy yêu cầu.');
  return view(row);
}

module.exports = { listClaims, getClaim };
