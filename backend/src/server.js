const { mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { createApp } = require('./app');
const { createPool } = require('./db');
const { migrate } = require('../db/migrate');
const { createCodeSender } = require('./auth');

const env = process.env;
const port = Number(env.PORT || 3000);
const host = env.HOST || '127.0.0.1';
const production = env.NODE_ENV === 'production';
const requireVerifiedEmail = production || env.REQUIRE_VERIFIED_EMAIL !== 'false';
const dataDir = resolve(env.DATA_DIR || './data');
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const onCode = createCodeSender(env);
if (production && !onCode) throw new Error('Production requires Gmail, Resend or a mail webhook');
if (!env.PUBLIC_BASE_URL && host !== '127.0.0.1' && host !== 'localhost') {
  throw new Error('Set PUBLIC_BASE_URL to the API origin reachable from the phone');
}
const url = new URL(env.PUBLIC_BASE_URL || 'http://127.0.0.1:' + port);
if (!['https:', 'http:'].includes(url.protocol) || (production && url.protocol !== 'https:') ||
    url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
  throw new Error('PUBLIC_BASE_URL must be an origin, HTTPS in production');
}
mkdirSync(dataDir, { recursive: true });
const db = createPool();
const app = createApp(db, {
  dataDir, publicBaseUrl: url.origin, requireVerifiedEmail, onCode, metricsToken: env.METRICS_TOKEN,
  production, webOrigins: (env.WEB_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
});
migrate(db).then(() => {
  const server = app.listen(port, host, () => {
    console.log('BKonnect backend listening on %s:%d | %s/health', host, port, url.origin);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => db.end()));
  }
}).catch(err => {
  console.error('Không mở được PostgreSQL. Kiểm tra DATABASE_URL và db/README.md.', err.message || err.code);
  process.exitCode = 1;
  return db.end();
});
