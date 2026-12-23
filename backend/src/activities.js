const { transaction } = require('./transaction');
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
    reasons.push('Cùng khu vực ' + (item.building || item.campus));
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

// Open posts arrive here without their secret details, so scores and reasons cannot reveal them.
// Recompute candidates from current posts. The matches table only holds pairs the owner read or dismissed.
async function activities(db, userId) {
  const [lostReports, foundPosts, claims, stored] = await Promise.all([
    listLost(db, userId), listFound(db, userId), listClaims(db, userId),
    db.query(`SELECT m.* FROM matches m JOIN lost_reports l ON l.id = m.lost_report_id
      WHERE l.owner_id = $1`, [userId]),
  ]);
  const flags = new Map(stored.rows.map(row => [row.lost_report_id + '_' + row.found_post_id, row]));
  const matches = [];
  const related = new Map();
  function add(lost, item, completed) {
    const { score, reasons } = scorePair(lost, item);
    if (!completed && score < 6) return;
    const id = lost.id + '_' + item.id;
    const status = completed ? 'COMPLETED' : flags.get(id)?.status === 'DISMISSED' ? 'DISMISSED' : 'POSSIBLE';
    related.set(item.id, item);
    matches.push({
      id, lostReportId: lost.id, foundPostId: item.id, score, reasons, status,
      isRead: completed || Boolean(flags.get(id)?.is_read),
      createdAt: lost.createdAt > item.createdAt ? lost.createdAt : item.createdAt,
    });
  }
  const reserved = new Set(claims.filter(claim => claim.status === 'ACCEPTED').map(claim => claim.lostPostId));
  const searching = lostReports.filter(report => report.status === 'SEARCHING' && !reserved.has(report.id));
  if (searching.length) {
    for (const item of await listOpen(db)) {
      if (item.finderId === userId) continue;
      for (const lost of searching) add(lost, item, false);
    }
  }
  const done = claims.filter(claim => claim.claimantId === userId && claim.status === 'COMPLETED' && claim.lostPostId);
  const { rows: returned } = await db.query("SELECT * FROM found_posts WHERE id = ANY($1) AND status = 'RETURNED'",
    [done.map(claim => claim.foundPostId)]);
  for (const claim of done) {
    const report = lostReports.find(lost => lost.id === claim.lostPostId);
    const item = returned.find(row => row.id === claim.foundPostId);
    if (report && item) add(report, toItem(item), true);
  }
  matches.sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt));
  return { lostReports, foundPosts, matches, matchedFoundPosts: [...related.values()], claims };
}

function installActivities(api, db) {
  api.get('/user/activities', async (req, res) => {
    res.json({ success: true, data: await activities(db, req.user.id) });
  });
  for (const action of ['read', 'dismiss']) {
    api.post('/matches/:id/' + action, async (req, res) => {
      const match = (await activities(db, req.user.id)).matches.find(row => row.id === req.params.id);
      requireThat(match, 404, 'Không tìm thấy gợi ý.');
      requireThat(match.status !== 'COMPLETED', 409, 'Đã trao trả.');
      const status = await transaction(db, async client => {
        const post = await client.query("SELECT 1 FROM found_posts WHERE id = $1 AND status = 'OPEN' FOR SHARE",
          [match.foundPostId]);
        const report = await client.query("SELECT 1 FROM lost_reports WHERE id = $1 AND status = 'SEARCHING' FOR SHARE",
          [match.lostReportId]);
        requireThat(post.rowCount && report.rowCount, 409, 'Bài không còn khả dụng.');
        // Reading a match never brings back one that was dismissed.
        const { rows: [saved] } = await client.query(`
          INSERT INTO matches (lost_report_id, found_post_id, score, reasons, status, is_read)
          VALUES ($1, $2, $3, $4, $5, true)
          ON CONFLICT (lost_report_id, found_post_id) DO UPDATE SET is_read = true,
            status = CASE WHEN excluded.status = 'DISMISSED' THEN 'DISMISSED' ELSE matches.status END
          RETURNING status
        `, [match.lostReportId, match.foundPostId, match.score, match.reasons,
          action === 'dismiss' ? 'DISMISSED' : match.status]);
        return saved.status;
      });
      res.json({ success: true, data: { ...match, isRead: true, status } });
    });
  }
}
module.exports = { installActivities };
