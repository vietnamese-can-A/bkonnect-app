// A migrated PostgreSQL schema of its own for each test or demo run. Never touches the real tables.
const { randomBytes } = require('node:crypto');
const { createPool } = require('../src/db');
const { migrate } = require('../db/migrate');

async function temporaryDatabase() {
  const schema = 'bkonnect_tmp_' + randomBytes(8).toString('hex');
  const connect = () => createPool(undefined, { options: '-c search_path=' + schema });
  const admin = createPool(undefined, { max: 1 });
  const database = {
    pool: connect(),
    async reconnect() {
      await database.pool.end();
      database.pool = connect();
    },
    async drop() {
      await database.pool.end();
      await admin.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
      await admin.end();
    },
  };
  try {
    await admin.query('CREATE SCHEMA ' + schema);
    await migrate(database.pool);
  } catch (err) {
    await database.drop().catch(() => {});
    throw err;
  }
  return database;
}
module.exports = { temporaryDatabase };
