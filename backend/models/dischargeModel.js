const { pool, withTransaction } = require('../config/db');
const { generateCode } = require('../utils/idGenerator');
const { roundMoney } = require('../utils/validators');
const { AppError } = require('../utils/response');
const { calculateCharges } = require('./billingModel');

async function listDischarges({ search, patientId, doctorId, limit = 10, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(dis.DischargeCode LIKE ? OR ad.AdmissionCode LIKE ? OR p.FullName LIKE ? OR p.PatientCode LIKE ? OR d.Name LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }
  if (patientId) {
    conditions.push('dis.PatientID = ?');
    params.push(Number(patientId));
  }
  if (doctorId) {
    conditions.push('dis.DoctorID = ?');
    params.push(Number(doctorId));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM Discharges dis
     JOIN Admissions ad ON ad.AdmissionID = dis.AdmissionID
     JOIN Patients p ON p.PatientID = dis.PatientID
     JOIN Doctors d ON d.DoctorID = dis.DoctorID
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT dis.*,
            ad.AdmissionCode, ad.AdmissionDate, ad.ReasonForAdmission,
            p.FullName AS PatientName, p.PatientCode,
            d.Name AS DoctorName,
            r.RoomNumber, r.RoomType, b.BedNumber,
            bl.InvoiceNumber, bl.FinalAmount, bl.PaymentStatus
     FROM Discharges dis
     JOIN Admissions ad ON ad.AdmissionID = dis.AdmissionID
     JOIN Patients p ON p.PatientID = dis.PatientID
     JOIN Doctors d ON d.DoctorID = dis.DoctorID
     JOIN Beds b ON b.BedID = ad.BedID
     JOIN Rooms r ON r.RoomID = b.RoomID
     LEFT JOIN Billing bl ON bl.BillID = dis.BillID
     ${where}
     ORDER BY dis.DischargeDate DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return { rows, total: countRows[0].total };
}

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT dis.*,
            ad.AdmissionCode, ad.AdmissionDate, ad.ReasonForAdmission,
            p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone,
            p.DateOfBirth, p.Gender, p.BloodGroup, p.Address AS PatientAddress,
            d.Name AS DoctorName, d.Qualification AS DoctorQualification,
            dep.DepartmentName,
            r.RoomNumber, r.RoomType, b.BedNumber,
            bl.InvoiceNumber, bl.FinalAmount, bl.PaidAmount, bl.PendingAmount, bl.PaymentStatus,
            u.FullName AS DischargedByName
     FROM Discharges dis
     JOIN Admissions ad ON ad.AdmissionID = dis.AdmissionID
     JOIN Patients p ON p.PatientID = dis.PatientID
     JOIN Doctors d ON d.DoctorID = dis.DoctorID
     JOIN Departments dep ON dep.DepartmentID = d.DepartmentID
     JOIN Beds b ON b.BedID = ad.BedID
     JOIN Rooms r ON r.RoomID = b.RoomID
     LEFT JOIN Billing bl ON bl.BillID = dis.BillID
     LEFT JOIN Users u ON u.UserID = dis.DischargedBy
     WHERE dis.DischargeID = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

/**
 * Discharge patient transactionally:
 * 1. Lock admission & verify still 'Admitted'
 * 2. Update Admission status to 'Discharged' + set DischargeDate
 * 3. Release allocated Bed ('Available')
 * 4. Optionally generate final hospital bill if requested
 * 5. Save Discharge summary record
 */
async function createDischarge({
  admissionId,
  dischargeDate,
  finalDiagnosis,
  treatmentSummary,
  dischargeInstructions,
  conditionAtDischarge = 'Recovered',
  generateFinalBill = true,
  additionalCharges = 0,
  discount = 0,
  dischargedBy,
}) {
  return withTransaction(async (conn) => {
    const [admRows] = await conn.query(
      `SELECT * FROM Admissions WHERE AdmissionID = ? FOR UPDATE`,
      [admissionId]
    );
    if (admRows.length === 0) {
      throw new AppError('Admission record not found.', 404);
    }
    const adm = admRows[0];
    if (adm.Status === 'Discharged') {
      throw new AppError('This patient has already been discharged for this admission.', 409);
    }

    const effDischargeDate = dischargeDate || new Date();

    // Update admission first so DATEDIFF uses final discharge date
    await conn.query(
      `UPDATE Admissions SET Status = 'Discharged', DischargeDate = ? WHERE AdmissionID = ?`,
      [effDischargeDate, admissionId]
    );

    // Release bed automatically
    await conn.query(`UPDATE Beds SET Status = 'Available' WHERE BedID = ?`, [adm.BedID]);

    // Check existing bill or auto-generate final bill
    let billId = null;
    if (generateFinalBill) {
      const calc = await calculateCharges(conn, {
        patientId: adm.PatientID,
        admissionId,
        additionalCharges,
        includeAllUnbilled: true,
      });
      if (calc.subtotal > 0) {
        const safeDiscount = roundMoney(discount || 0);
        if (safeDiscount < 0 || safeDiscount > calc.subtotal) {
          throw new AppError('Discount must be between 0 and the final bill subtotal.', 400);
        }
        const finalAmount = roundMoney(calc.subtotal - safeDiscount);
        const invoiceNumber = await generateCode(conn, 'Billing', 'InvoiceNumber', 'INV', true);
        const [billRes] = await conn.query(
          `INSERT INTO Billing
           (InvoiceNumber, PatientID, AdmissionID,
            ConsultationCharges, MedicineCharges, LabCharges, RoomCharges, AdmissionCharges, AdditionalCharges,
            Subtotal, Discount, FinalAmount, PaidAmount, PendingAmount, PaymentStatus, Notes, CreatedBy)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
          [
            invoiceNumber,
            adm.PatientID,
            admissionId,
            calc.consultationCharges,
            calc.medicineCharges,
            calc.labCharges,
            calc.roomCharges,
            calc.admissionCharges,
            calc.additionalCharges,
            calc.subtotal,
            safeDiscount,
            finalAmount,
            finalAmount,
            finalAmount === 0 ? 'Paid' : 'Pending',
            `Final discharge bill for admission ${adm.AdmissionCode}`,
            dischargedBy || null,
          ]
        );
        billId = billRes.insertId;
        for (const item of calc.items) {
          await conn.query(
            `INSERT INTO BillItems (BillID, ItemType, ReferenceID, Description, Quantity, UnitPrice, TotalPrice)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [billId, item.itemType, item.referenceId, item.description, item.quantity, item.unitPrice, item.totalPrice]
          );
        }
      }
    } else {
      const [existingBill] = await conn.query(
        `SELECT BillID FROM Billing WHERE AdmissionID = ? ORDER BY BillDate DESC LIMIT 1`,
        [admissionId]
      );
      if (existingBill.length > 0) {
        billId = existingBill[0].BillID;
      }
    }

    const dischargeCode = await generateCode(conn, 'Discharges', 'DischargeCode', 'DIS', true);
    const [res] = await conn.query(
      `INSERT INTO Discharges
       (DischargeCode, AdmissionID, PatientID, DoctorID, BillID, DischargeDate,
        FinalDiagnosis, TreatmentSummary, DischargeInstructions, ConditionAtDischarge, DischargedBy)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        dischargeCode,
        admissionId,
        adm.PatientID,
        adm.DoctorID,
        billId,
        effDischargeDate,
        finalDiagnosis,
        treatmentSummary,
        dischargeInstructions || null,
        conditionAtDischarge,
        dischargedBy || null,
      ]
    );

    return res.insertId;
  }).then((id) => findById(id));
}

module.exports = {
  listDischarges,
  findById,
  createDischarge,
};
