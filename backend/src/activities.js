const { categoryCodeFor, listFound, listOpen, toItem } = require('./items');
const { listLost, listClaims } = require('./workflow');
const { requireThat } = require('./validation');

function normalize(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// Same 3/2/2/2/1 scoring model as the mobile prototype. Missing values don't match.
function scorePair(lost, item) {
  let score = 0;
  const reasons = [];
  const category = categoryCodeFor(lost.category);
  if (category && category === item.categoryCode) {
    score += 3;
    reasons.push('Cùng danh mục');
  }
  const color = normalize(lost.color);
  if (color && color !== 'nhieu mau' && color === normalize(item.color)) {
    score += 2;
    reasons.push('Cùng màu');
  }
  const location = ' ' + normalize([item.campus, item.building, item.specificLocation].join(' ')) + ' ';
  const places = lost.building ? [lost.building, ...lost.possibleLocations] : lost.possibleLocations;
  if (places.some(place => {
    const key = normalize(place);
    return key.length >= 2 && !/^co so [12]$/.test(key) && location.includes(' ' + key + ' ');
  })) {
    score += 2;
    reasons.push('Cùng khu vực ' + item.building);
  }
  const hour = 3600000;
  const found = Date.parse(item.foundAt);
  if (found >= Date.parse(lost.lostAt) - 6 * hour &&
      found <= Date.parse(lost.lostUntil || lost.lostAt) + 30 * 24 * hour) {
    score += 2;
    reasons.push('Thời gian phù hợp');
  }
  const terms = new Set(normalize(item.title).split(' '));
  if (normalize(lost.itemName).split(' ').some(term => term.length >= 3 &&
      !['cai', 'chiec', 'hop', 'mau', 'vat'].includes(term) && terms.has(term))) {
    score++;
    reasons.push('Tên vật phẩm tương đồng');
  }
  return { score, reasons };
}

// Recompute candidates from current posts. Persist only user actions on stable pair IDs.
function activities(db, userId) {
  const lostReports = listLost(db, userId);
  const foundPosts = listFound(db, userId);
  const claims = listClaims(db, userId);
  const flags = new Map(db.prepare('SELECT matchId, dismissed FROM matchFlags WHERE ownerId=?')
    .all(userId).map(row => [row.matchId, row.dismissed]));
  const matches = [];
  const related = new Map();
  function add(lost, item, completed) {
    const { score, reasons } = scorePair(lost, item);
    if (!completed && score < 6) return;
    const id = lost.id + '_' + item.id;
    const status = completed ? 'COMPLETED' : flags.get(id) ? 'DISMISSED' : 'POSSIBLE';
    related.set(item.id, item);
    matches.push({
      id, lostReportId: lost.id, foundPostId: item.id, score, reasons, status,
      isRead: completed || flags.has(id),
      createdAt: lost.createdAt > item.createdAt ? lost.createdAt : item.createdAt,
    });
  }
  const reserved = new Set(claims.filter(claim => claim.status === 'ACCEPTED').map(claim => claim.lostPostId));
  const searching = lostReports.filter(report => report.status === 'SEARCHING' && !reserved.has(report.id));
  if (searching.length) {
    for (const item of listOpen(db)) {
      if (item.finderId === userId) continue;
      for (const lost of searching) add(lost, item, false);
    }
  }
  const returned = db.prepare("SELECT * FROM items WHERE id=? AND status='RETURNED'");
  for (const claim of claims) {
    if (claim.claimantId !== userId || claim.status !== 'COMPLETED' || !claim.lostPostId) continue;
    const report = lostReports.find(lost => lost.id === claim.lostPostId);
    const item = returned.get(claim.foundPostId);
    if (report && item) add(report, toItem(item), true);
  }
  matches.sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt));
  return { lostReports, foundPosts, matches, matchedFoundPosts: [...related.values()], claims };
}

function installActivities(api, db) {
  api.get('/user/activities', (req, res) => {
    res.json({ success: true, data: activities(db, req.user.id) });
  });
  for (const action of ['read', 'dismiss']) {
    api.post('/matches/:id/' + action, (req, res) => {
      const match = activities(db, req.user.id).matches.find(row => row.id === req.params.id);
      requireThat(match, 404, 'Không tìm thấy gợi ý.');
      requireThat(match.status !== 'COMPLETED', 409, 'Đã trao trả.');
      const dismissed = action === 'dismiss' || match.status === 'DISMISSED';
      db.prepare(`INSERT INTO matchFlags (ownerId,matchId,dismissed) VALUES (?,?,?)
        ON CONFLICT(ownerId,matchId) DO UPDATE SET dismissed=max(dismissed,excluded.dismissed)`)
        .run(req.user.id, match.id, Number(dismissed));
      res.json({ success: true, data: { ...match, isRead: true, status: dismissed ? 'DISMISSED' : 'POSSIBLE' } });
    });
  }
}
module.exports = { installActivities };
