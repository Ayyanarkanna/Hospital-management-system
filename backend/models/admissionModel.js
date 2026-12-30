const { pool, withTransaction } = require('../config/db');
const { generateCode } = require('../utils/idGenerator');
const { AppError } = require('../utils/response');

async function listAdmissions({ search, status, patientId, doctorId, limit = 10, offset = 0, all = false }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(ad.AdmissionCode LIKE ? OR p.FullName LIKE ? OR p.PatientCode LIKE ? OR d.Name LIKE ? OR r.RoomNumber LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }
  if (status) {
    conditions.push('ad.Status = ?');
    params.push(status);
  }
  if (patientId) {
    conditions.push('ad.PatientID = ?');
    params.push(Number(patientId));
  }
  if (doctorId) {
    conditions.push('ad.DoctorID = ?');
    params.push(Number(doctorId));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM Admissions ad
     JOIN Patients p ON p.PatientID = ad.PatientID
     JOIN Doctors d ON d.DoctorID = ad.DoctorID
     JOIN Beds b ON b.BedID = ad.BedID
     JOIN Rooms r ON r.RoomID = b.RoomID
     ${where}`,
    params
  );

  let sql = `
    SELECT ad.AdmissionID, ad.AdmissionCode, ad.PatientID, ad.DoctorID, ad.BedID,
           ad.AdmissionDate, ad.DischargeDate, ad.ReasonForAdmission, ad.AdmissionCharge,
           ad.Status, ad.CreatedAt,
           p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone, p.Gender, p.BloodGroup,
           d.Name AS DoctorName, d.ConsultationFee,
           b.BedNumber, r.RoomID, r.RoomNumber, r.RoomType, r.ChargePerDay,
           GREATEST(1, DATEDIFF(COALESCE(ad.DischargeDate, NOW()), ad.AdmissionDate)) AS StayDays
    FROM Admissions ad
    JOIN Patients p ON p.PatientID = ad.PatientID
    JOIN Doctors d ON d.DoctorID = ad.DoctorID
    JOIN Beds b ON b.BedID = ad.BedID
    JOIN Rooms r ON r.RoomID = b.RoomID
    ${where}
    ORDER BY ad.AdmissionDate DESC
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
    `SELECT ad.AdmissionID, ad.AdmissionCode, ad.PatientID, ad.DoctorID, ad.BedID,
            ad.AdmissionDate, ad.DischargeDate, ad.ReasonForAdmission, ad.AdmissionCharge,
            ad.Status, ad.CreatedAt,
            p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone,
            p.DateOfBirth, p.Gender, p.BloodGroup, p.Address AS PatientAddress,
            d.Name AS DoctorName, d.ConsultationFee,
            dep.DepartmentName,
            b.BedNumber, r.RoomID, r.RoomNumber, r.RoomType, r.Floor, r.ChargePerDay,
            GREATEST(1, DATEDIFF(COALESCE(ad.DischargeDate, NOW()), ad.AdmissionDate)) AS StayDays
     FROM Admissions ad
     JOIN Patients p ON p.PatientID = ad.PatientID
     JOIN Doctors d ON d.DoctorID = ad.DoctorID
     JOIN Departments dep ON dep.DepartmentID = d.DepartmentID
     JOIN Beds b ON b.BedID = ad.BedID
     JOIN Rooms r ON r.RoomID = b.RoomID
     WHERE ad.AdmissionID = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function createAdmission({ patientId, doctorId, bedId, admissionDate, reasonForAdmission, admissionCharge = 500, admittedBy }) {
  return withTransaction(async (conn) => {
    // Check if patient is already admitted
    const [existingPat] = await conn.query(
      `SELECT AdmissionID FROM Admissions WHERE PatientID = ? AND Status = 'Admitted' LIMIT 1`,
      [patientId]
    );
    if (existingPat.length > 0) {
      throw new AppError('This patient already has an active admission.', 409);
    }

    // Lock the selected bed
    const [bedRows] = await conn.query(
      `SELECT b.BedID, b.Status, b.BedNumber, r.RoomNumber, r.Status AS RoomStatus
       FROM Beds b
       JOIN Rooms r ON r.RoomID = b.RoomID
       WHERE b.BedID = ? FOR UPDATE`,
      [bedId]
    );
    if (bedRows.length === 0) {
      throw new AppError('Selected bed not found.', 404);
    }
    if (bedRows[0].RoomStatus !== 'Active') {
      throw new AppError('Selected room is under maintenance.', 400);
    }
    if (bedRows[0].Status !== 'Available') {
      throw new AppError(`Bed ${bedRows[0].RoomNumber}/${bedRows[0].BedNumber} is not available.`, 409);
    }

    const [activeBed] = await conn.query(
      `SELECT AdmissionID FROM Admissions WHERE BedID = ? AND Status = 'Admitted' LIMIT 1`,
      [bedId]
    );
    if (activeBed.length > 0) {
      throw new AppError('Selected bed is already assigned to another active admission.', 409);
    }

    const code = await generateCode(conn, 'Admissions', 'AdmissionCode', 'ADM', true);
    const [result] = await conn.query(
      `INSERT INTO Admissions
       (AdmissionCode, PatientID, DoctorID, BedID, AdmissionDate, ReasonForAdmission, AdmissionCharge, Status, AdmittedBy)
       VALUES (?, ?, ?, ?, COALESCE(?, NOW()), ?, ?, 'Admitted', ?)`,
      [code, patientId, doctorId, bedId, admissionDate || null, reasonForAdmission, admissionCharge, admittedBy || null]
    );

    await conn.query(`UPDATE Beds SET Status = 'Occupied' WHERE BedID = ?`, [bedId]);

    return result.insertId;
  }).then((id) => findById(id));
}

async function updateAdmission(id, { doctorId, reasonForAdmission, admissionCharge }) {
  const [existing] = await pool.query(`SELECT * FROM Admissions WHERE AdmissionID = ? LIMIT 1`, [id]);
  if (existing.length === 0) return null;

  await pool.query(
    `UPDATE Admissions
     SET DoctorID = ?, ReasonForAdmission = ?, AdmissionCharge = ?
     WHERE AdmissionID = ?`,
    [
      doctorId || existing[0].DoctorID,
      reasonForAdmission || existing[0].ReasonForAdmission,
      admissionCharge !== undefined ? admissionCharge : existing[0].AdmissionCharge,
      id,
    ]
  );
  return findById(id);
}

module.exports = {
  listAdmissions,
  findById,
  createAdmission,
  updateAdmission,
};
