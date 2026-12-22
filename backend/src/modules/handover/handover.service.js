const { transaction } = require('../../transaction');
const { requireThat } = require('../../validation');
const { getClaim, lockClaim } = require('../claims/claim.repository');

function handover(db, user, id, reopen) {
  return transaction(db, async client => {
    const claim = await lockClaim(client, user, id);
    if (claim.status === (reopen ? 'FAILED' : 'COMPLETED')) return claim;
    requireThat(claim.status === 'ACCEPTED', 409, 'Cần một yêu cầu đang bàn giao.');

    if (reopen) {
      await client.query("UPDATE claims SET handed_over = false, received = false, status = 'FAILED' WHERE id = $1", [id]);
    } else {
      // A retry can only confirm the same role, never the other participant's role.
      const handedOver = claim.handedOver || user === claim.finderId;
      const received = claim.received || user === claim.claimantId;
      await client.query('UPDATE claims SET handed_over = $1, received = $2 WHERE id = $3', [handedOver, received, id]);
      if (handedOver && received) {
        // Closes both posts and the competing claims. Defined in db/migrations/004_backend_features.sql.
        const { rows: [{ done }] } = await client.query('SELECT complete_handover($1, $2, $3) AS done',
          [claim.foundPostId, claim.claimantId, claim.lostPostId]);
        requireThat(done, 409, 'Trạng thái bài nhặt hoặc bài mất không hợp lệ.');
      }
    }
    return getClaim(client, user, id);
  });
}

module.exports = { handover };
