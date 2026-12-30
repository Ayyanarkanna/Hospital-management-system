const { pool, withTransaction } = require('../config/db');
const { generateCode } = require('../utils/idGenerator');

async function listMedicines({ search, category, lowStock, all = false, limit = 10, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(MedicineName LIKE ? OR GenericName LIKE ? OR MedicineCode LIKE ? OR Manufacturer LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (category) {
    conditions.push('Category = ?');
    params.push(category);
  }
  if (lowStock === 'true' || lowStock === true) {
    conditions.push('StockQuantity <= ReorderLevel');
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM Medicines ${where}`, params);

  let sql = `
    SELECT *, (ExpiryDate < CURDATE()) AS IsExpired,
           (StockQuantity <= ReorderLevel) AS IsLowStock
    FROM Medicines
    ${where}
    ORDER BY MedicineName ASC
  `;
  const queryParams = [...params];
  if (!all) {
    sql += ' LIMIT ? OFFSET ?';
    queryParams.push(limit, offset);
  }

  const [rows] = await pool.query(sql, queryParams);
  return { rows, total: countRows[0].total };
}

async function findById(id) {
  const [rows] = await pool.query(`SELECT * FROM Medicines WHERE MedicineID = ? LIMIT 1`, [id]);
  return rows[0] || null;
}

async function createMedicine(data) {
  return withTransaction(async (conn) => {
    const code = await generateCode(conn, 'Medicines', 'MedicineCode', 'MED', false);
    const [result] = await conn.query(
      `INSERT INTO Medicines
       (MedicineCode, MedicineName, GenericName, Category, StockQuantity, ReorderLevel, UnitPrice, ExpiryDate, Manufacturer)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        data.medicineName,
        data.genericName || null,
        data.category || null,
        data.stockQuantity,
        data.reorderLevel !== undefined ? data.reorderLevel : 10,
        data.unitPrice,
        data.expiryDate,
        data.manufacturer,
      ]
    );
    const [rows] = await conn.query(`SELECT * FROM Medicines WHERE MedicineID = ?`, [result.insertId]);
    return rows[0];
  });
}

async function updateMedicine(id, data) {
  const [result] = await pool.query(
    `UPDATE Medicines
     SET MedicineName = ?, GenericName = ?, Category = ?, StockQuantity = ?, ReorderLevel = ?,
         UnitPrice = ?, ExpiryDate = ?, Manufacturer = ?
     WHERE MedicineID = ?`,
    [
      data.medicineName,
      data.genericName || null,
      data.category || null,
      data.stockQuantity,
      data.reorderLevel !== undefined ? data.reorderLevel : 10,
      data.unitPrice,
      data.expiryDate,
      data.manufacturer,
      id,
    ]
  );
  return result.affectedRows > 0 ? findById(id) : null;
}

async function deleteMedicine(id) {
  const [result] = await pool.query(`DELETE FROM Medicines WHERE MedicineID = ?`, [id]);
  return result.affectedRows > 0;
}

module.exports = {
  listMedicines,
  findById,
  createMedicine,
  updateMedicine,
  deleteMedicine,
};
