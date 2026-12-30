const { pool } = require('../config/db');

async function listDepartments({ search, includeInactive = false, all = false, limit = 10, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (!includeInactive) {
    conditions.push('d.IsActive = 1');
  }
  if (search) {
    conditions.push('(d.DepartmentName LIKE ? OR d.Description LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM Departments d ${where}`,
    params
  );

  let sql = `
    SELECT d.*,
           (SELECT COUNT(*) FROM Doctors doc WHERE doc.DepartmentID = d.DepartmentID) AS DoctorCount
    FROM Departments d
    ${where}
    ORDER BY d.DepartmentName ASC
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
    `SELECT d.*,
            (SELECT COUNT(*) FROM Doctors doc WHERE doc.DepartmentID = d.DepartmentID) AS DoctorCount
     FROM Departments d WHERE d.DepartmentID = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function createDepartment({ departmentName, description, isActive = 1 }) {
  const [result] = await pool.query(
    `INSERT INTO Departments (DepartmentName, Description, IsActive) VALUES (?, ?, ?)`,
    [departmentName, description || null, isActive ? 1 : 0]
  );
  return findById(result.insertId);
}

async function updateDepartment(id, { departmentName, description, isActive }) {
  const [result] = await pool.query(
    `UPDATE Departments SET DepartmentName = ?, Description = ?, IsActive = ? WHERE DepartmentID = ?`,
    [departmentName, description || null, isActive ? 1 : 0, id]
  );
  return result.affectedRows > 0 ? findById(id) : null;
}

async function deleteDepartment(id) {
  const [result] = await pool.query(`DELETE FROM Departments WHERE DepartmentID = ?`, [id]);
  return result.affectedRows > 0;
}

module.exports = {
  listDepartments,
  findById,
  createDepartment,
  updateDepartment,
  deleteDepartment,
};
