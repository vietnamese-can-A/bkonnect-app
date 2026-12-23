// Adds two verified accounts to the local database for trying the matching feature.
// Run from backend: node --env-file=.env scripts/test-accounts.js
// Only inserts missing accounts. Never updates or deletes anything, and never sends email.
const { randomBytes, scryptSync } = require('node:crypto');
const { createPool } = require('../src/db');

const password = 'matching-test';
// Real student IDs have seven digits. The .invalid domain can never receive mail.
const accounts = [
  { name: 'Test Mất Đồ', studentId: '900001', email: 'test-lost@bkonnect.invalid' },
  { name: 'Test Nhặt Đồ', studentId: '900002', email: 'test-found@bkonnect.invalid' },
];

// Same format as hashPassword in src/auth.js, which is not exported.
function hashPassword(value) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(value, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 }).toString('hex');
}

function requireLocalDatabase() {
  const host = URL.parse(process.env.DATABASE_URL || '')?.hostname;
  if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(host)) {
    throw new Error('Script này chỉ chạy với PostgreSQL trên chính máy này. Kiểm tra DATABASE_URL trong backend/.env.');
  }
}

async function addAccount(db, { name, studentId, email }) {
  const { rowCount } = await db.query(`INSERT INTO users (full_name, student_id, email, password_hash, email_verified)
    VALUES ($1, $2, $3, $4, true) ON CONFLICT DO NOTHING`, [name, studentId, email, hashPassword(password)]);
  if (rowCount) return 'đã tạo';
  const { rows } = await db.query('SELECT 1 FROM users WHERE student_id = $1 AND email = $2', [studentId, email]);
  if (!rows.length) throw new Error('MSSV ' + studentId + ' đã thuộc về một tài khoản khác. Script không thay đổi tài khoản đó.');
  return 'đã có sẵn, giữ nguyên';
}

async function main() {
  requireLocalDatabase();
  const db = createPool();
  try {
    for (const account of accounts) {
      const result = await addAccount(db, account);
      console.log(account.name + ' | MSSV ' + account.studentId + ' | mật khẩu ' + password + ' | ' + result);
    }
  } finally {
    await db.end();
  }
}

main().catch(error => {
  console.error(error.code === '42P01' || error.code === '42703'
    ? 'Database chưa có đủ bảng. Hãy khởi động backend một lần rồi chạy lại script.'
    : 'Không tạo được tài khoản: ' + (error.message || error.code));
  process.exitCode = 1;
});
