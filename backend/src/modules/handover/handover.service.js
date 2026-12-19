const { transaction } = require('../../db');
const { requireThat } = require('../../validation');
const { getClaim } = require('../claims/claim.repository');

function complete(db, claim) {
  const found = db.prepare(`
    UPDATE items SET status = 'RETURNED' WHERE id = ? AND finderId = ? AND status = 'OPEN'
  `).run(claim.foundPostId, claim.finderId);
  requireThat(found.changes === 1, 409, 'Trạng thái bài nhặt không hợp lệ.');

  if (claim.lostPostId) {
    const lost = db.prepare(`
      UPDATE lostPosts SET status = 'RECOVERED' WHERE id = ? AND ownerId = ? AND status = 'SEARCHING'
    `).run(claim.lostPostId, claim.claimantId);
    requireThat(lost.changes === 1, 409, 'Trạng thái bài mất không hợp lệ.');
  }
  db.prepare("UPDATE claims SET status = 'COMPLETED' WHERE id = ?").run(claim.id);
  db.prepare(`
    UPDATE claims SET status = 'REJECTED'
    WHERE status = 'PENDING' AND (foundPostId = ? OR lostPostId = ?)
  `).run(claim.foundPostId, claim.lostPostId);
}

function handover(db, user, id, reopen) {
  return transaction(db, () => {
    const claim = getClaim(db, user, id);
    if (claim.status === (reopen ? 'FAILED' : 'COMPLETED')) return claim;
    requireThat(claim.status === 'ACCEPTED', 409, 'Cần một yêu cầu đang bàn giao.');

    if (reopen) {
      db.prepare("UPDATE claims SET handedOver = 0, received = 0, status = 'FAILED' WHERE id = ?").run(id);
    } else {
      // A retry can only confirm the same role, never the other participant's role.
      const handedOver = claim.handedOver || user === claim.finderId;
      const received = claim.received || user === claim.claimantId;
      db.prepare('UPDATE claims SET handedOver = ?, received = ? WHERE id = ?')
        .run(Number(handedOver), Number(received), id);
      if (handedOver && received) complete(db, claim);
    }
    return getClaim(db, user, id);
  });
}

module.exports = { handover };
