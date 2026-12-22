function requireThat(condition, status, message) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
function fields(input, allowed) {
  requireThat(input && typeof input === 'object' && !Array.isArray(input), 400, 'Cần một JSON object.');
  for (const key of Object.keys(input)) {
    requireThat(allowed.includes(key), 400, 'Trường không được phép: ' + key);
  }
}
function text(value, label) {
  requireThat(typeof value === 'string' && value.trim() && value.length <= 2000, 400, 'Giá trị không hợp lệ: ' + label);
  return value.trim();
}
// PostgreSQL raises an error when a uuid column is compared with any other text.
function isId(value) {
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}
module.exports = { requireThat, fields, text, isId };
