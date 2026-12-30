const { pool } = require('../config/db');

async function listSpecializations({ search, includeInactive = false, all = false, limit = 10, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (!includeInactive) {
    conditions.push('s.IsActive = 1');
  }
  if (search) {
    conditions.push('(s.SpecializationName LIKE ? OR s.Description LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM Specializations s ${where}`,
    params
  );

  let sql = `
    SELECT s.*,
           (SELECT COUNT(*) FROM Doctors doc WHERE doc.SpecializationID = s.SpecializationID) AS DoctorCount
    FROM Specializations s
    ${where}
    ORDER BY s.SpecializationName ASC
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
  const [rows] = await pool.query(
    `SELECT s.*,
            (SELECT COUNT(*) FROM Doctors doc WHERE doc.SpecializationID = s.SpecializationID) AS DoctorCount
     FROM Specializations s WHERE s.SpecializationID = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function createSpecialization({ specializationName, description, isActive = 1 }) {
  const [result] = await pool.query(
    `INSERT INTO Specializations (SpecializationName, Description, IsActive) VALUES (?, ?, ?)`,
    [specializationName, description || null, isActive ? 1 : 0]
  );
  return findById(result.insertId);
}

async function updateSpecialization(id, { specializationName, description, isActive }) {
  const [result] = await pool.query(
    `UPDATE Specializations SET SpecializationName = ?, Description = ?, IsActive = ? WHERE SpecializationID = ?`,
    [specializationName, description || null, isActive ? 1 : 0, id]
  );
  return result.affectedRows > 0 ? findById(id) : null;
}

async function deleteSpecialization(id) {
  const [result] = await pool.query(`DELETE FROM Specializations WHERE SpecializationID = ?`, [id]);
  return result.affectedRows > 0;
}

module.exports = {
  listSpecializations,
  findById,
  createSpecialization,
  updateSpecialization,
  deleteSpecialization,
};
