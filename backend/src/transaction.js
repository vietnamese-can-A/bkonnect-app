// Runs fn on one connection. READ COMMITTED: lock the rows a decision depends on before reading them,
// always in the order found post, lost report, claim.
async function transaction(pool, fn) {
  const client = await pool.connect();
  let broken;
  try {
    await client.query('BEGIN');
    const value = await fn(client);
    await client.query('COMMIT');
    return value;
  } catch (err) {
    await client.query('ROLLBACK').catch(error => { broken = error; });
    throw err;
  } finally {
    client.release(broken);
  }
}
module.exports = { transaction };
