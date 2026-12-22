const { transaction } = require('../../transaction');
const { fields, requireThat, text, isId } = require('../../validation');
const { getLost } = require('../lost-posts/lost-post.repository');
const { getClaim, lockClaim } = require('./claim.repository');

async function checkAvailable(client, itemId, claimantId, lostPostId) {
  const { rows: [item] } = isId(itemId)
    ? await client.query("SELECT finder_id, status FROM found_posts WHERE id = $1 AND status <> 'DELETED' FOR UPDATE", [itemId])
    : { rows: [] };
  requireThat(item, 404, 'Không tìm thấy bài nhặt.');
  requireThat(item.finder_id !== claimantId, 403, 'Không thể nhận đồ từ chính mình.');
  const reserved = await client.query("SELECT 1 FROM claims WHERE found_post_id = $1 AND status = 'ACCEPTED'", [itemId]);
  requireThat(item.status === 'OPEN' && !reserved.rowCount, 409, 'Đồ đang bàn giao hoặc đã đóng.');

  if (lostPostId) {
    const lost = await getLost(client, claimantId, lostPostId, { lock: true });
    requireThat(lost, 404, 'Không tìm thấy bài mất.');
    const active = await client.query("SELECT 1 FROM claims WHERE lost_report_id = $1 AND status = 'ACCEPTED'", [lostPostId]);
    requireThat(lost.status === 'SEARCHING' && !active.rowCount, 409, 'Bài mất không còn khả dụng.');
  }
}

async function createClaim(db, user, itemId, input) {
  fields(input, ['lostPostId', 'note', 'contactPhone']);
  const note = text(input.note, 'note');
  const phone = input.contactPhone === undefined ? null : text(input.contactPhone, 'contactPhone');
  const lostPostId = input.lostPostId === undefined ? null : text(input.lostPostId, 'lostPostId');
  return transaction(db, async client => {
    await checkAvailable(client, itemId, user, lostPostId);
    const pending = await client.query(`
      SELECT 1 FROM claims WHERE found_post_id = $1 AND claimant_id = $2 AND status = 'PENDING'
    `, [itemId, user]);
    requireThat(!pending.rowCount, 409, 'Bạn đã gửi yêu cầu và đang chờ duyệt.');
    const { rows: [{ id }] } = await client.query(`
      INSERT INTO claims (found_post_id, lost_report_id, claimant_id, note, contact_phone)
      VALUES ($1, $2, $3, $4, $5) RETURNING id
    `, [itemId, lostPostId, user, note, phone]);
    return getClaim(client, user, id);
  });
}

function decide(db, user, id, decision) {
  return transaction(db, async client => {
    const claim = await lockClaim(client, user, id);
    requireThat(user === claim.finderId, 403, 'Chỉ người nhặt được duyệt.');
    requireThat(claim.status === 'PENDING', 409, 'Yêu cầu đã được xử lý.');
    if (decision === 'accept') {
      await checkAvailable(client, claim.foundPostId, claim.claimantId, claim.lostPostId);
    }
    await client.query('UPDATE claims SET status = $1 WHERE id = $2',
      [decision === 'accept' ? 'ACCEPTED' : 'REJECTED', id]);
    return getClaim(client, user, id);
  });
}

module.exports = { createClaim, decide };
