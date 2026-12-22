// Optional Prometheus endpoint. Never label metrics with email, URL parameters or item data.
const { createHash, timingSafeEqual } = require('node:crypto');

function installMetrics(app, db, secret) {
  if (!secret) return;
  if (secret.length < 32) throw new Error('METRICS_TOKEN must have at least 32 characters');
  const hash = text => createHash('sha256').update(text).digest();
  const expected = hash('Bearer ' + secret);
  const responses = [0, 0, 0, 0, 0, 0];
  let seconds = 0;

  app.use('/api/v1', (req, res, next) => {
    if (req.method !== 'OPTIONS') {
      const start = process.hrtime.bigint();
      res.once('finish', () => {
        responses[Math.floor(res.statusCode / 100)]++;
        seconds += Number(process.hrtime.bigint() - start) / 1e9;
      });
    }
    next();
  });

  app.get('/metrics', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!timingSafeEqual(hash(req.get('Authorization') || ''), expected)) return res.sendStatus(403);
    const { rows } = await db.query('SELECT status, count(*)::int AS n FROM claims GROUP BY status');
    const counts = new Map(rows.map(row => [row.status, row.n]));
    const lines = [
      '# TYPE bkonnect_claims gauge',
      ...['PENDING','ACCEPTED','COMPLETED','REJECTED','FAILED'].map(status =>
        'bkonnect_claims{status="' + status + '"} ' + (counts.get(status) || 0)),
      '# TYPE bkonnect_api_requests_total counter',
      ...[2, 3, 4, 5].map(n => 'bkonnect_api_requests_total{code="' + n + 'xx"} ' + responses[n]),
      '# TYPE bkonnect_api_duration_seconds_total counter',
      'bkonnect_api_duration_seconds_total ' + seconds.toFixed(6),
    ];
    res.set('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    return res.send(lines.join('\n') + '\n');
  });
}
module.exports = { installMetrics };
