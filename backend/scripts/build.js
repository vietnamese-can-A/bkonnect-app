/* global __dirname */
// Plain Node.js: validate each source and package only the runtime JS and schema.
const { execFileSync } = require('node:child_process');
const { copyFileSync, mkdirSync, readdirSync, mkdtempSync, rmSync } = require('node:fs');
const { dirname, join, resolve } = require('node:path');
const { tmpdir } = require('node:os');

const source = resolve(__dirname, '../src');
const dist = resolve(__dirname, '../dist');
if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Use Node.js 24.11 or newer');
const files = readdirSync(source, { recursive: true }).filter(path => path.endsWith('.js'));
for (const file of files) execFileSync(process.execPath, ['--check', join(source, file)], { stdio: 'inherit' });
if (process.argv.includes('--check')) {
  console.log('Syntax OK: ' + files.length + ' JS files');
} else {
  const tmp = mkdtempSync(join(tmpdir(), 'bkonnect-build-'));
  try {
    for (const file of [...files, 'schema.sql']) {
      const target = join(dist, file);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(source, file), target);
    }
    const { openDatabase } = require(join(dist, 'db.js'));
    const { createApp } = require(join(dist, 'app.js'));
    const db = openDatabase(':memory:');
    try {
      createApp(db, { dataDir: tmp, publicBaseUrl: 'http://127.0.0.1' });
    } finally {
      db.close();
    }
    console.log('Built backend/dist. Schema and Express routes loaded.');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
