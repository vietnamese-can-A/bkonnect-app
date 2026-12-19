const { Pool } = require('pg');

function createPool(connectionString = process.env.DATABASE_URL, options = {}) {
  if (!connectionString) {
    throw new Error('A PostgreSQL connection URL is required');
  }

  const pool = new Pool({ connectionString, connectionTimeoutMillis: 5000, ...options });
  pool.on('error', (error) => {
    console.error('Idle PostgreSQL connection failed:', error.message);
  });
  return pool;
}

module.exports = { createPool };
