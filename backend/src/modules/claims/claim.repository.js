const { requireThat, isId } = require('../../validation');

// Apply participant visibility in SQL and project contacts only after the finder has accepted.
const visibleClaims = `
  SELECT c.id, c.found_post_id, c.lost_report_id, c.claimant_id, p.finder_id, c.note,
         c.status, c.handed_over, c.received, c.created_at, p.title,
         CASE WHEN c.status IN ('ACCEPTED','COMPLETED')
           THEN coalesce(c.contact_phone, claimant.email) END AS claimant_contact,
         CASE WHEN c.status IN ('ACCEPTED','COMPLETED') THEN finder.email END AS finder_contact
  FROM claims c
  JOIN found_posts p ON p.id = c.found_post_id
  JOIN users claimant ON claimant.id = c.claimant_id
  JOIN users finder ON finder.id = p.finder_id
  WHERE (c.claimant_id = $1 OR p.finder_id = $1)
`;

function view(row) {
  const claim = {
    id: row.id, foundPostId: row.found_post_id, lostPostId: row.lost_report_id,
    claimantId: row.claimant_id, finderId: row.finder_id, note: row.note, status: row.status,
    createdAt: row.created_at.toISOString(), itemTitle: row.title,
  };
  if (row.finder_contact) claim.contacts = { claimant: row.claimant_contact, finder: row.finder_contact };
  return { ...claim, handedOver: row.handed_over, received: row.received };
}

async function listClaims(db, userId) {
  const { rows } = await db.query(visibleClaims + ' ORDER BY c.created_at DESC, c.id', [userId]);
  return rows.map(view);
}

async function getClaim(db, userId, id) {
  const { rows: [row] } = isId(id)
    ? await db.query(visibleClaims + ' AND c.id = $2', [userId, id])
    : { rows: [] };
  requireThat(row, 404, 'Không tìm thấy yêu cầu.');
  return view(row);
}

// Lock both posts, then read the claim: its status only changes under these locks.
async function lockClaim(client, userId, id) {
  const { foundPostId, lostPostId } = await getClaim(client, userId, id);
  await client.query('SELECT 1 FROM found_posts WHERE id = $1 FOR UPDATE', [foundPostId]);
  if (lostPostId) await client.query('SELECT 1 FROM lost_reports WHERE id = $1 FOR UPDATE', [lostPostId]);
  return getClaim(client, userId, id);
}

module.exports = { listClaims, getClaim, lockClaim };
