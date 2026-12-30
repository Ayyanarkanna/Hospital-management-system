/**
 * Generate human-readable unique codes (e.g. PAT-2026-0001, INV-2026-0001)
 */
async function generateCode(conn, table, column, prefix, includeYear = true) {
  const year = new Date().getFullYear();
  const base = includeYear ? `${prefix}-${year}-` : `${prefix}-`;
  const [rows] = await conn.query(
    `SELECT \`${column}\` AS code FROM \`${table}\` WHERE \`${column}\` LIKE ? ORDER BY \`${column}\` DESC LIMIT 1`,
    [`${base}%`]
  );

  let nextNum = 1;
  if (rows.length > 0 && rows[0].code) {
    const parts = String(rows[0].code).split('-');
    const last = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(last)) {
      nextNum = last + 1;
    }
  }
  return `${base}${String(nextNum).padStart(4, '0')}`;
}

module.exports = {
  generateCode,
};
