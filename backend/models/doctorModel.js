const { pool, withTransaction } = require('../config/db');
const { generateCode } = require('../utils/idGenerator');

async function listDoctors({ search, departmentId, specializationId, status, all = false, limit = 10, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(d.Name LIKE ? OR d.DoctorCode LIKE ? OR d.Email LIKE ? OR d.Phone LIKE ? OR dep.DepartmentName LIKE ? OR sp.SpecializationName LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like);
  }
  if (departmentId) {
    conditions.push(`d.DepartmentID = ?`);
    params.push(Number(departmentId));
  }
  if (specializationId) {
    conditions.push(`d.SpecializationID = ?`);
    params.push(Number(specializationId));
  }
  if (status) {
    conditions.push(`d.AvailabilityStatus = ?`);
    params.push(status);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM Doctors d
     JOIN Departments dep ON dep.DepartmentID = d.DepartmentID
     JOIN Specializations sp ON sp.SpecializationID = d.SpecializationID
     ${where}`,
    params
  );

  let sql = `
    SELECT d.*, dep.DepartmentName, sp.SpecializationName, u.Username
    FROM Doctors d
    JOIN Departments dep ON dep.DepartmentID = d.DepartmentID
    JOIN Specializations sp ON sp.SpecializationID = d.SpecializationID
    LEFT JOIN Users u ON u.UserID = d.UserID
    ${where}
    ORDER BY d.Name ASC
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
    `SELECT d.*, dep.DepartmentName, sp.SpecializationName, u.Username
     FROM Doctors d
     JOIN Departments dep ON dep.DepartmentID = d.DepartmentID
     JOIN Specializations sp ON sp.SpecializationID = d.SpecializationID
     LEFT JOIN Users u ON u.UserID = d.UserID
     WHERE d.DoctorID = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function createDoctor({ name, specializationId, departmentId, phone, email, qualification, consultationFee, availabilityStatus, userId }) {
  return withTransaction(async (conn) => {
    const doctorCode = await generateCode(conn, 'Doctors', 'DoctorCode', 'DOC', false);
    const [result] = await conn.query(
      `INSERT INTO Doctors
       (DoctorCode, UserID, Name, SpecializationID, DepartmentID, Phone, Email, Qualification, ConsultationFee, AvailabilityStatus)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        doctorCode,
        userId || null,
        name,
        specializationId,
        departmentId,
        phone,
        email,
        qualification || null,
        consultationFee,
        availabilityStatus || 'Available',
      ]
    );
    const [rows] = await conn.query(
      `SELECT d.*, dep.DepartmentName, sp.SpecializationName
       FROM Doctors d
       JOIN Departments dep ON dep.DepartmentID = d.DepartmentID
       JOIN Specializations sp ON sp.SpecializationID = d.SpecializationID
       WHERE d.DoctorID = ?`,
      [result.insertId]
    );
    return rows[0];
  });
}

async function updateDoctor(id, { name, specializationId, departmentId, phone, email, qualification, consultationFee, availabilityStatus, userId }) {
  const [result] = await pool.query(
    `UPDATE Doctors
     SET UserID = ?, Name = ?, SpecializationID = ?, DepartmentID = ?, Phone = ?, Email = ?,
         Qualification = ?, ConsultationFee = ?, AvailabilityStatus = ?
     WHERE DoctorID = ?`,
    [
      userId || null,
      name,
      specializationId,
      departmentId,
      phone,
      email,
      qualification || null,
      consultationFee,
      availabilityStatus || 'Available',
      id,
    ]
  );
  return result.affectedRows > 0 ? findById(id) : null;
}

async function deleteDoctor(id) {
  const [result] = await pool.query(`DELETE FROM Doctors WHERE DoctorID = ?`, [id]);
  return result.affectedRows > 0;
}

module.exports = {
  listDoctors,
  findById,
  createDoctor,
  updateDoctor,
  deleteDoctor,
};
