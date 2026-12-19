/* global __dirname */
const { DatabaseSync } = require('node:sqlite');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// SQLite serializes writers. Hold the write lock only for synchronous SQL and decisions.
function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = fn();
    if (value && typeof value.then === 'function') throw new Error('Async work inside SQLite transaction');
    db.exec('COMMIT');
    return value;
  } catch (err) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw err;
  }
}

function openDatabase(filename) {
  const db = new DatabaseSync(filename);
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > 1) throw new Error('Database was created by a newer backend version');
    if (version === 0) {
      const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
      transaction(db, () => db.exec(schema));
    }
    return db;
  } catch (err) {
    db.close();
    throw err;
  }
}
module.exports = { openDatabase, transaction };
