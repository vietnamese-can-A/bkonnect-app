// AI contribution record for the backend and its tests: ../../AI_ASSISTANCE.md.
const express = require('express');
const { browserAccess } = require('./web');
const { installMetrics } = require('./metrics');
const { installAuth } = require('./auth');
const { installItems } = require('./items');
const { installWorkflow } = require('./workflow');
const { installActivities } = require('./activities');
const { claimPhotos } = require('./claim-photos');
const { installUploads } = require('./uploads');

const codes = {
  400: 'INVALID_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND',
  409: 'CONFLICT', 413: 'PAYLOAD_TOO_LARGE', 415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED', 503: 'UNAVAILABLE',
};

function createApp(db, options = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.get('/health', async (req, res) => {
    await db.query('SELECT 1 FROM users LIMIT 1');
    res.json({ success: true, data: { status: 'ok' } });
  });
  const api = express.Router();
  installMetrics(app, db, options.metricsToken);
  app.use('/api/v1', browserAccess(options), api);
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, express.json({ limit: '64kb' }));

  const authenticate = installAuth(api, db, options);
  api.use(authenticate);
  installItems(api, db);
  const photos = claimPhotos(options);
  photos.install(app, api);
  installWorkflow(api, db, photos);
  installActivities(api, db);
  installUploads(app, api, options);

  app.use((req, res) => res.status(404).json({
    success: false, errorCode: 'NOT_FOUND', message: 'Không tìm thấy API.',
  }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    // SQLSTATE class 22: PostgreSQL cannot store the value, such as text with a NUL character.
    const badValue = /^22...$/.test(err.code);
    const status = badValue ? 400 : Object.hasOwn(codes, err.status) ? Number(err.status) : 500;
    let message = err.message;
    if (status === 500) {
      console.error('Unhandled backend error:', err.code || err.name);
      message = 'Lỗi máy chủ.';
    } else if (badValue) {
      message = 'Dữ liệu không hợp lệ.';
    } else if (err.type === 'entity.parse.failed') {
      message = 'JSON không hợp lệ.';
    } else if (status === 413) {
      message = 'Dữ liệu gửi lên quá lớn.';
    } else if (status === 404 && err.code === 'ENOENT') {
      message = 'Không tìm thấy ảnh.';
    }
    res.status(status).json({
      success: false, errorCode: err.errorCode || codes[status] || 'INTERNAL_ERROR', message,
    });
  });
  return app;
}
module.exports = { createApp };
