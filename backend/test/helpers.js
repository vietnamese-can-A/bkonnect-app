const assert = require('node:assert/strict');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { openDatabase } = require('../src/db');
const { createApp } = require('../src/app');

async function fixture(t, options = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'bkonnect-test-'));
  let db, server, base;
  async function start() {
    db = openDatabase(join(dataDir, 'test.sqlite'));
    const app = createApp(db, { dataDir, publicBaseUrl: 'https://photos.example.test', ...options });
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  }
  async function stop() {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
  await start();
  t.after(async () => {
    await stop();
    rmSync(dataDir, { recursive: true, force: true });
  });

  async function call(method, path, body, token, status = 200) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const response = await fetch(base + path, { method, headers, body });
    const result = response.status === 204 ? null : await response.json();
    assert.equal(response.status, status, method + ' ' + path + ' ' + (result?.message || response.status));
    if (result) assert.equal(result.success, response.ok);
    return result?.data;
  }

  const signup = n => call('POST', '/auth/register', {
    fullName: 'Sinh viên ' + n, email: 'student' + n + '@hcmut.edu.vn',
    studentId: String(2200000 + n), password: 'test-only-' + n,
  }, undefined, 201);
  return { call, signup, get base() { return base; }, get db() { return db; },
    async restart() { await stop(); await start(); } };
}
module.exports = { fixture };
