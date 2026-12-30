const { pool, withTransaction } = require('../config/db');
const { generateCode } = require('../utils/idGenerator');

async function listPatients({ search, bloodGroup, gender, includeInactive = false, all = false, limit = 10, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (!includeInactive) {
    conditions.push('p.IsActive = 1');
  }
  if (search) {
    conditions.push(`(p.FullName LIKE ? OR p.PatientCode LIKE ? OR p.Phone LIKE ? OR CAST(p.PatientID AS CHAR) = ?)`);
    const like = `%${search}%`;
    params.push(like, like, like, search.trim());
  }
  if (bloodGroup) {
    conditions.push('p.BloodGroup = ?');
    params.push(bloodGroup);
  }
  if (gender) {
    conditions.push('p.Gender = ?');
    params.push(gender);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM Patients p ${where}`, params);

  let sql = `
    SELECT p.*,
           TIMESTAMPDIFF(YEAR, p.DateOfBirth, CURDATE()) AS Age,
           (SELECT COUNT(*) FROM Appointments a WHERE a.PatientID = p.PatientID) AS AppointmentCount,
           (SELECT COUNT(*) FROM Admissions ad WHERE ad.PatientID = p.PatientID AND ad.Status = 'Admitted') AS ActiveAdmissionCount
    FROM Patients p
    ${where}
    ORDER BY p.RegistrationDate DESC, p.PatientID DESC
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
    `SELECT p.*, TIMESTAMPDIFF(YEAR, p.DateOfBirth, CURDATE()) AS Age
     FROM Patients p
     WHERE p.PatientID = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function createPatient(data) {
  return withTransaction(async (conn) => {
    const patientCode = await generateCode(conn, 'Patients', 'PatientCode', 'PAT', true);
    const [result] = await conn.query(
      `INSERT INTO Patients
       (PatientCode, FullName, DateOfBirth, Gender, Phone, Email, Address, BloodGroup, EmergencyContactName, EmergencyContactPhone, IsActive)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        patientCode,
        data.fullName,
        data.dateOfBirth,
        data.gender,
        data.phone,
        data.email || null,
        data.address,
        data.bloodGroup || 'Unknown',
        data.emergencyContactName || null,
        data.emergencyContactPhone || null,
      ]
    );
    const [rows] = await conn.query(
      `SELECT p.*, TIMESTAMPDIFF(YEAR, p.DateOfBirth, CURDATE()) AS Age FROM Patients p WHERE p.PatientID = ?`,
      [result.insertId]
    );
    return rows[0];
  });
}

async function updatePatient(id, data) {
  const [result] = await pool.query(
    `UPDATE Patients
     SET FullName = ?, DateOfBirth = ?, Gender = ?, Phone = ?, Email = ?, Address = ?,
         BloodGroup = ?, EmergencyContactName = ?, EmergencyContactPhone = ?, IsActive = ?
     WHERE PatientID = ?`,
    [
      data.fullName,
      data.dateOfBirth,
      data.gender,
      data.phone,
      data.email || null,
      data.address,
      data.bloodGroup || 'Unknown',
      data.emergencyContactName || null,
      data.emergencyContactPhone || null,
      data.isActive === undefined ? 1 : data.isActive ? 1 : 0,
      id,
    ]
  );
  return result.affectedRows > 0 ? findById(id) : null;
}

async function deactivateOrDeletePatient(id) {
  // Check for linked records
  const [links] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM Appointments WHERE PatientID = ?) AS appts,
       (SELECT COUNT(*) FROM Admissions WHERE PatientID = ?) AS adms,
       (SELECT COUNT(*) FROM Billing WHERE PatientID = ?) AS bills,
       (SELECT COUNT(*) FROM PatientTests WHERE PatientID = ?) AS tests`,
    [id, id, id, id]
  );
  const totalLinks =
    Number(links[0].appts) + Number(links[0].adms) + Number(links[0].bills) + Number(links[0].tests);

  if (totalLinks > 0) {
    await pool.query(`UPDATE Patients SET IsActive = 0 WHERE PatientID = ?`, [id]);
    return { mode: 'deactivated', message: 'Patient has linked medical records and was safely deactivated.' };
  }
  const [result] = await pool.query(`DELETE FROM Patients WHERE PatientID = ?`, [id]);
  if (result.affectedRows === 0) return null;
  return { mode: 'deleted', message: 'Patient deleted successfully.' };
}

async function getMedicalHistory(patientId) {
  const patient = await findById(patientId);
  if (!patient) return null;

  const [appointments] = await pool.query(
    `SELECT a.*, d.Name AS DoctorName, dep.DepartmentName
     FROM Appointments a
     JOIN Doctors d ON d.DoctorID = a.DoctorID
     JOIN Departments dep ON dep.DepartmentID = a.DepartmentID
     WHERE a.PatientID = ?
     ORDER BY a.AppointmentDate DESC`,
    [patientId]
  );

  const [consultations] = await pool.query(
    `SELECT c.*, d.Name AS DoctorName, a.AppointmentCode
     FROM Consultations c
     JOIN Doctors d ON d.DoctorID = c.DoctorID
     JOIN Appointments a ON a.AppointmentID = c.AppointmentID
     WHERE c.PatientID = ?
     ORDER BY c.ConsultationDate DESC`,
    [patientId]
  );

  const [prescriptions] = await pool.query(
    `SELECT pr.*, d.Name AS DoctorName
     FROM Prescriptions pr
     JOIN Doctors d ON d.DoctorID = pr.DoctorID
     WHERE pr.PatientID = ?
     ORDER BY pr.PrescriptionDate DESC`,
    [patientId]
  );

  for (const pr of prescriptions) {
    const [items] = await pool.query(
      `SELECT pi.*, m.MedicineName
       FROM PrescriptionItems pi
       JOIN Medicines m ON m.MedicineID = pi.MedicineID
       WHERE pi.PrescriptionID = ?`,
      [pr.PrescriptionID]
    );
    pr.items = items;
  }

  const [labTests] = await pool.query(
    `SELECT pt.*, lt.TestName, lt.Category, lt.NormalRange, lt.Unit, d.Name AS DoctorName
     FROM PatientTests pt
     JOIN LabTests lt ON lt.LabTestID = pt.LabTestID
     LEFT JOIN Doctors d ON d.DoctorID = pt.DoctorID
     WHERE pt.PatientID = ?
     ORDER BY pt.OrderDate DESC`,
    [patientId]
  );

  const [admissions] = await pool.query(
    `SELECT ad.*, d.Name AS DoctorName, r.RoomNumber, r.RoomType, b.BedNumber
     FROM Admissions ad
     JOIN Doctors d ON d.DoctorID = ad.DoctorID
     JOIN Beds b ON b.BedID = ad.BedID
     JOIN Rooms r ON r.RoomID = b.RoomID
     WHERE ad.PatientID = ?
     ORDER BY ad.AdmissionDate DESC`,
    [patientId]
  );

  const [bills] = await pool.query(
    `SELECT * FROM Billing WHERE PatientID = ? ORDER BY BillDate DESC`,
    [patientId]
  );

  const [discharges] = await pool.query(
    `SELECT dis.*, d.Name AS DoctorName, ad.AdmissionCode
     FROM Discharges dis
     JOIN Doctors d ON d.DoctorID = dis.DoctorID
     JOIN Admissions ad ON ad.AdmissionID = dis.AdmissionID
     WHERE dis.PatientID = ?
     ORDER BY dis.DischargeDate DESC`,
    [patientId]
  );

  return {
    patient,
    appointments,
    consultations,
    prescriptions,
    labTests,
    admissions,
    bills,
    discharges,
  };
}

module.exports = {
  listPatients,
  findById,
  createPatient,
  updatePatient,
  deactivateOrDeletePatient,
  getMedicalHistory,
};
