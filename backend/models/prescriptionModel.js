const { pool, withTransaction } = require('../config/db');
const { generateCode } = require('../utils/idGenerator');
const { AppError } = require('../utils/response');

async function listPrescriptions({ search, status, doctorId, patientId, limit = 10, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(pr.PrescriptionCode LIKE ? OR p.FullName LIKE ? OR p.PatientCode LIKE ? OR d.Name LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (status) {
    conditions.push('pr.DispenseStatus = ?');
    params.push(status);
  }
  if (doctorId) {
    conditions.push('pr.DoctorID = ?');
    params.push(Number(doctorId));
  }
  if (patientId) {
    conditions.push('pr.PatientID = ?');
    params.push(Number(patientId));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM Prescriptions pr
     JOIN Patients p ON p.PatientID = pr.PatientID
     JOIN Doctors d ON d.DoctorID = pr.DoctorID
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT pr.*,
            p.FullName AS PatientName, p.PatientCode,
            d.Name AS DoctorName,
            c.Diagnosis,
            (SELECT COUNT(*) FROM PrescriptionItems pi WHERE pi.PrescriptionID = pr.PrescriptionID) AS ItemCount,
            (SELECT COALESCE(SUM(pi.Quantity * pi.UnitPrice), 0) FROM PrescriptionItems pi WHERE pi.PrescriptionID = pr.PrescriptionID) AS TotalAmount
     FROM Prescriptions pr
     JOIN Patients p ON p.PatientID = pr.PatientID
     JOIN Doctors d ON d.DoctorID = pr.DoctorID
     JOIN Consultations c ON c.ConsultationID = pr.ConsultationID
     ${where}
     ORDER BY pr.PrescriptionDate DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return { rows, total: countRows[0].total };
}

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT pr.*,
            p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone,
            p.DateOfBirth, p.Gender, p.BloodGroup, p.Address AS PatientAddress,
            d.Name AS DoctorName, d.Qualification AS DoctorQualification,
            dep.DepartmentName, sp.SpecializationName,
            c.Symptoms, c.Diagnosis, c.VitalSigns,
            u.FullName AS DispensedByName
     FROM Prescriptions pr
     JOIN Patients p ON p.PatientID = pr.PatientID
     JOIN Doctors d ON d.DoctorID = pr.DoctorID
     JOIN Departments dep ON dep.DepartmentID = d.DepartmentID
     JOIN Specializations sp ON sp.SpecializationID = d.SpecializationID
     JOIN Consultations c ON c.ConsultationID = pr.ConsultationID
     LEFT JOIN Users u ON u.UserID = pr.DispensedBy
     WHERE pr.PrescriptionID = ?
     LIMIT 1`,
    [id]
  );
  if (rows.length === 0) return null;

  const [items] = await pool.query(
    `SELECT pi.*, m.MedicineName, m.MedicineCode, m.StockQuantity, m.Manufacturer,
            (pi.Quantity * pi.UnitPrice) AS LineTotal
     FROM PrescriptionItems pi
     JOIN Medicines m ON m.MedicineID = pi.MedicineID
     WHERE pi.PrescriptionID = ?
     ORDER BY pi.PrescriptionItemID ASC`,
    [id]
  );
  rows[0].items = items;
  return rows[0];
}

async function createPrescription({ consultationId, generalInstructions, items, dispenseNow = false, userId }) {
  return withTransaction(async (conn) => {
    const [consRows] = await conn.query(
      `SELECT * FROM Consultations WHERE ConsultationID = ? LIMIT 1`,
      [consultationId]
    );
    if (consRows.length === 0) {
      throw new AppError('Consultation not found.', 404);
    }
    const cons = consRows[0];

    const code = await generateCode(conn, 'Prescriptions', 'PrescriptionCode', 'RX', true);
    const [prResult] = await conn.query(
      `INSERT INTO Prescriptions
       (PrescriptionCode, ConsultationID, PatientID, DoctorID, GeneralInstructions, DispenseStatus)
       VALUES (?, ?, ?, ?, ?, 'Pending')`,
      [code, consultationId, cons.PatientID, cons.DoctorID, generalInstructions || null]
    );
    const prescriptionId = prResult.insertId;

    for (const item of items) {
      const [medRows] = await conn.query(
        `SELECT MedicineID, MedicineName, UnitPrice, StockQuantity, ExpiryDate
         FROM Medicines WHERE MedicineID = ? FOR UPDATE`,
        [item.medicineId]
      );
      if (medRows.length === 0) {
        throw new AppError(`Medicine ID ${item.medicineId} not found.`, 404);
      }
      const med = medRows[0];

      if (dispenseNow) {
        if (med.StockQuantity < item.quantity) {
          throw new AppError(
            `Insufficient stock for ${med.MedicineName}. Available: ${med.StockQuantity}, Requested: ${item.quantity}.`,
            400
          );
        }
        await conn.query(
          `UPDATE Medicines SET StockQuantity = StockQuantity - ? WHERE MedicineID = ?`,
          [item.quantity, med.MedicineID]
        );
      }

      await conn.query(
        `INSERT INTO PrescriptionItems
         (PrescriptionID, MedicineID, Dosage, Frequency, DurationDays, Quantity, UnitPrice, Instructions)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          prescriptionId,
          med.MedicineID,
          item.dosage,
          item.frequency,
          item.durationDays,
          item.quantity,
          med.UnitPrice,
          item.instructions || null,
        ]
      );
    }

    if (dispenseNow) {
      await conn.query(
        `UPDATE Prescriptions
         SET DispenseStatus = 'Dispensed', DispensedAt = NOW(), DispensedBy = ?
         WHERE PrescriptionID = ?`,
        [userId || null, prescriptionId]
      );
    }

    return prescriptionId;
  }).then((prescriptionId) => findById(prescriptionId));
}

async function dispensePrescription(prescriptionId, userId) {
  return withTransaction(async (conn) => {
    const [prRows] = await conn.query(
      `SELECT * FROM Prescriptions WHERE PrescriptionID = ? FOR UPDATE`,
      [prescriptionId]
    );
    if (prRows.length === 0) {
      throw new AppError('Prescription not found.', 404);
    }
    const pr = prRows[0];
    if (pr.DispenseStatus === 'Dispensed') {
      throw new AppError('This prescription has already been dispensed.', 400);
    }
    if (pr.DispenseStatus === 'Cancelled') {
      throw new AppError('Cancelled prescriptions cannot be dispensed.', 400);
    }

    const [items] = await conn.query(
      `SELECT * FROM PrescriptionItems WHERE PrescriptionID = ?`,
      [prescriptionId]
    );
    if (items.length === 0) {
      throw new AppError('Prescription has no medicines to dispense.', 400);
    }

    // Lock and verify all medicines before deducting stock
    for (const item of items) {
      const [medRows] = await conn.query(
        `SELECT MedicineID, MedicineName, StockQuantity FROM Medicines WHERE MedicineID = ? FOR UPDATE`,
        [item.MedicineID]
      );
      if (medRows.length === 0) {
        throw new AppError(`Medicine ID ${item.MedicineID} no longer exists.`, 404);
      }
      if (medRows[0].StockQuantity < item.Quantity) {
        throw new AppError(
          `Insufficient stock for ${medRows[0].MedicineName}. Available: ${medRows[0].StockQuantity}, Required: ${item.Quantity}.`,
          400
        );
      }
    }

    for (const item of items) {
      await conn.query(
        `UPDATE Medicines SET StockQuantity = StockQuantity - ? WHERE MedicineID = ?`,
        [item.Quantity, item.MedicineID]
      );
    }

    await conn.query(
      `UPDATE Prescriptions
       SET DispenseStatus = 'Dispensed', DispensedAt = NOW(), DispensedBy = ?
       WHERE PrescriptionID = ?`,
      [userId || null, prescriptionId]
    );

    return prescriptionId;
  }).then((id) => findById(id));
}

async function cancelPrescription(prescriptionId) {
  const [rows] = await pool.query(`SELECT DispenseStatus FROM Prescriptions WHERE PrescriptionID = ?`, [prescriptionId]);
  if (rows.length === 0) return null;
  if (rows[0].DispenseStatus === 'Dispensed') {
    throw new AppError('Cannot cancel a prescription that has already been dispensed.', 400);
  }
  await pool.query(`UPDATE Prescriptions SET DispenseStatus = 'Cancelled' WHERE PrescriptionID = ?`, [prescriptionId]);
  return findById(prescriptionId);
}

module.exports = {
  listPrescriptions,
  findById,
  createPrescription,
  dispensePrescription,
  cancelPrescription,
};
