const { randomUUID } = require('node:crypto');
const { transaction } = require('../../db');
const { fields, requireThat, text } = require('../../validation');
const { getLost } = require('../lost-posts/lost-post.repository');
const { getClaim } = require('./claim.repository');

function availableItem(db, itemId, claimantId, lostPostId) {
  const item = db.prepare("SELECT finderId, status FROM items WHERE id = ? AND status != 'DELETED'").get(itemId);
  requireThat(item, 404, 'Không tìm thấy bài nhặt.');
  requireThat(item.finderId !== claimantId, 403, 'Không thể nhận đồ từ chính mình.');
  const reserved = db.prepare("SELECT 1 FROM claims WHERE foundPostId = ? AND status = 'ACCEPTED'").get(itemId);
  requireThat(item.status === 'OPEN' && !reserved, 409, 'Đồ đang bàn giao hoặc đã đóng.');

  if (lostPostId) {
    const lost = getLost(db, claimantId, lostPostId);
    requireThat(lost, 404, 'Không tìm thấy bài mất.');
    const active = db.prepare("SELECT 1 FROM claims WHERE lostPostId = ? AND status = 'ACCEPTED'").get(lostPostId);
    requireThat(lost.status === 'SEARCHING' && !active, 409, 'Bài mất không còn khả dụng.');
  }
  return item;
}

function createClaim(db, user, itemId, input) {
  fields(input, ['lostPostId', 'note', 'contactPhone']);
  const note = text(input.note, 'note');
  const phone = input.contactPhone === undefined ? null : text(input.contactPhone, 'contactPhone');
  const lostPostId = input.lostPostId === undefined ? null : text(input.lostPostId, 'lostPostId');
  return transaction(db, () => {
    const item = availableItem(db, itemId, user, lostPostId);
    const pending = db.prepare(`
      SELECT 1 FROM claims WHERE foundPostId = ? AND claimantId = ? AND status = 'PENDING'
    `).get(itemId, user);
    requireThat(!pending, 409, 'Bạn đã gửi yêu cầu và đang chờ duyệt.');
    const id = randomUUID();
    db.prepare(`
      INSERT INTO claims (id, foundPostId, lostPostId, claimantId, finderId, note, contactPhone,
                          status, handedOver, received, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, 0, ?)
    `).run(id, itemId, lostPostId, user, item.finderId, note, phone, new Date().toISOString());
    return getClaim(db, user, id);
  });
}

function decide(db, user, id, decision) {
  return transaction(db, () => {
    const claim = getClaim(db, user, id);
    requireThat(user === claim.finderId, 403, 'Chỉ người nhặt được duyệt.');
    requireThat(claim.status === 'PENDING', 409, 'Yêu cầu đã được xử lý.');
    if (decision === 'accept') {
      availableItem(db, claim.foundPostId, claim.claimantId, claim.lostPostId);
    }
    db.prepare('UPDATE claims SET status = ? WHERE id = ?')
      .run(decision === 'accept' ? 'ACCEPTED' : 'REJECTED', id);
    return getClaim(db, user, id);
  });
}

module.exports = { createClaim, decide };
