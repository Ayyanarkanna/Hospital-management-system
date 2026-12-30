const { pool, withTransaction } = require('../config/db');
const { generateCode } = require('../utils/idGenerator');
const { AppError } = require('../utils/response');

// --- Lab Tests Catalog ---
async function listLabTests({ search, category, includeInactive = false, all = false, limit = 10, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (!includeInactive) {
    conditions.push('IsActive = 1');
  }
  if (search) {
    conditions.push('(TestName LIKE ? OR TestCode LIKE ? OR Category LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (category) {
    conditions.push('Category = ?');
    params.push(category);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM LabTests ${where}`, params);

  let sql = `SELECT * FROM LabTests ${where} ORDER BY Category ASC, TestName ASC`;
  const queryParams = [...params];
  if (!all) {
    sql += ' LIMIT ? OFFSET ?';
    queryParams.push(limit, offset);
  }
  const [rows] = await pool.query(sql, queryParams);
  return { rows, total: countRows[0].total };
}

async function createLabTest(data) {
  return withTransaction(async (conn) => {
    const code = await generateCode(conn, 'LabTests', 'TestCode', 'LAB', false);
    const [result] = await conn.query(
      `INSERT INTO LabTests (TestCode, TestName, Category, Description, NormalRange, Unit, Price, IsActive)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [code, data.testName, data.category, data.description || null, data.normalRange || null, data.unit || null, data.price]
    );
    const [rows] = await conn.query(`SELECT * FROM LabTests WHERE LabTestID = ?`, [result.insertId]);
    return rows[0];
  });
}

async function updateLabTest(id, data) {
  const [result] = await pool.query(
    `UPDATE LabTests
     SET TestName = ?, Category = ?, Description = ?, NormalRange = ?, Unit = ?, Price = ?, IsActive = ?
     WHERE LabTestID = ?`,
    [
      data.testName,
      data.category,
      data.description || null,
      data.normalRange || null,
      data.unit || null,
      data.price,
      data.isActive === undefined ? 1 : data.isActive ? 1 : 0,
      id,
    ]
  );
  if (result.affectedRows === 0) return null;
  const [rows] = await pool.query(`SELECT * FROM LabTests WHERE LabTestID = ?`, [id]);
  return rows[0];
}

async function deleteLabTest(id) {
  const [result] = await pool.query(`DELETE FROM LabTests WHERE LabTestID = ?`, [id]);
  return result.affectedRows > 0;
}

// --- Patient Lab Orders & Results ---
async function listPatientTests({ search, status, patientId, doctorId, limit = 10, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(pt.LabOrderCode LIKE ? OR p.FullName LIKE ? OR p.PatientCode LIKE ? OR lt.TestName LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (status) {
    conditions.push('pt.Status = ?');
    params.push(status);
  }
  if (patientId) {
    conditions.push('pt.PatientID = ?');
    params.push(Number(patientId));
  }
  if (doctorId) {
    conditions.push('pt.DoctorID = ?');
    params.push(Number(doctorId));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM PatientTests pt
     JOIN Patients p ON p.PatientID = pt.PatientID
     JOIN LabTests lt ON lt.LabTestID = pt.LabTestID
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT pt.*,
            p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone, p.Gender, p.BloodGroup,
            lt.TestName, lt.TestCode, lt.Category, lt.NormalRange, lt.Unit,
            d.Name AS DoctorName
     FROM PatientTests pt
     JOIN Patients p ON p.PatientID = pt.PatientID
     JOIN LabTests lt ON lt.LabTestID = pt.LabTestID
     LEFT JOIN Doctors d ON d.DoctorID = pt.DoctorID
     ${where}
     ORDER BY pt.OrderDate DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return { rows, total: countRows[0].total };
}

async function findPatientTestById(id) {
  const [rows] = await pool.query(
    `SELECT pt.*,
            p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone,
            p.DateOfBirth, p.Gender, p.BloodGroup, p.Address AS PatientAddress,
            lt.TestName, lt.TestCode, lt.Category, lt.NormalRange, lt.Unit, lt.Description AS TestDescription,
            d.Name AS DoctorName
     FROM PatientTests pt
     JOIN Patients p ON p.PatientID = pt.PatientID
     JOIN LabTests lt ON lt.LabTestID = pt.LabTestID
     LEFT JOIN Doctors d ON d.DoctorID = pt.DoctorID
     WHERE pt.PatientTestID = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function assignPatientTest({ patientId, doctorId, consultationId, labTestId, remarks }) {
  return withTransaction(async (conn) => {
    const [testRows] = await conn.query(`SELECT LabTestID, Price FROM LabTests WHERE LabTestID = ? LIMIT 1`, [labTestId]);
    if (testRows.length === 0) {
      throw new AppError('Selected laboratory test not found.', 404);
    }
    const code = await generateCode(conn, 'PatientTests', 'LabOrderCode', 'LBO', true);
    const [result] = await conn.query(
      `INSERT INTO PatientTests
       (LabOrderCode, PatientID, DoctorID, ConsultationID, LabTestID, TestFee, Remarks, Status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')`,
      [code, patientId, doctorId || null, consultationId || null, labTestId, testRows[0].Price, remarks || null]
    );
    return result.insertId;
  }).then((id) => findPatientTestById(id));
}

async function updatePatientTestResult(id, { resultValue, remarks, status }) {
  const [existing] = await pool.query(`SELECT * FROM PatientTests WHERE PatientTestID = ? LIMIT 1`, [id]);
  if (existing.length === 0) return null;

  const newStatus = status || existing[0].Status;
  const completedDate = newStatus === 'Completed' ? new Date() : existing[0].CompletedDate;

  await pool.query(
    `UPDATE PatientTests
     SET ResultValue = ?, Remarks = ?, Status = ?, CompletedDate = ?
     WHERE PatientTestID = ?`,
    [
      resultValue !== undefined ? resultValue : existing[0].ResultValue,
      remarks !== undefined ? remarks : existing[0].Remarks,
      newStatus,
      completedDate,
      id,
    ]
  );
  return findPatientTestById(id);
}

async function deletePatientTest(id) {
  const [result] = await pool.query(`DELETE FROM PatientTests WHERE PatientTestID = ?`, [id]);
  return result.affectedRows > 0;
}

module.exports = {
  listLabTests,
  createLabTest,
  updateLabTest,
  deleteLabTest,
  listPatientTests,
  findPatientTestById,
  assignPatientTest,
  updatePatientTestResult,
  deletePatientTest,
};
