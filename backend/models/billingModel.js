const { pool, withTransaction } = require('../config/db');
const { generateCode } = require('../utils/idGenerator');
const { roundMoney } = require('../utils/validators');
const { AppError } = require('../utils/response');

/**
 * Preview/calculate patient charges dynamically from MySQL records.
 * Used both for backend preview and authoritative bill generation.
 */
async function calculateCharges(conn, { patientId, admissionId = null, appointmentId = null, additionalCharges = 0, includeAllUnbilled = true }) {
  const items = [];
  let consultationCharges = 0;
  let medicineCharges = 0;
  let labCharges = 0;
  let roomCharges = 0;
  let admissionCharges = 0;

  // 1. Consultation fees
  if (appointmentId) {
    const [appts] = await conn.query(
      `SELECT a.AppointmentID, a.AppointmentCode, d.Name AS DoctorName, d.ConsultationFee
       FROM Appointments a
       JOIN Doctors d ON d.DoctorID = a.DoctorID
       WHERE a.AppointmentID = ? AND a.PatientID = ? AND a.Status <> 'Cancelled'`,
      [appointmentId, patientId]
    );
    for (const a of appts) {
      const fee = roundMoney(a.ConsultationFee);
      consultationCharges += fee;
      items.push({
        itemType: 'Consultation',
        referenceId: a.AppointmentID,
        description: `Consultation Fee - ${a.DoctorName} (${a.AppointmentCode})`,
        quantity: 1,
        unitPrice: fee,
        totalPrice: fee,
      });
    }
  } else if (includeAllUnbilled) {
    const [appts] = await conn.query(
      `SELECT a.AppointmentID, a.AppointmentCode, d.Name AS DoctorName, d.ConsultationFee
       FROM Appointments a
       JOIN Doctors d ON d.DoctorID = a.DoctorID
       WHERE a.PatientID = ?
         AND a.Status IN ('Completed', 'Confirmed', 'Scheduled')
         AND NOT EXISTS (
           SELECT 1 FROM BillItems bi
           WHERE bi.ItemType = 'Consultation' AND bi.ReferenceID = a.AppointmentID
         )`,
      [patientId]
    );
    for (const a of appts) {
      const fee = roundMoney(a.ConsultationFee);
      consultationCharges += fee;
      items.push({
        itemType: 'Consultation',
        referenceId: a.AppointmentID,
        description: `Consultation Fee - ${a.DoctorName} (${a.AppointmentCode})`,
        quantity: 1,
        unitPrice: fee,
        totalPrice: fee,
      });
    }
  }

  // 2. Medicine charges (from dispensed or pending prescriptions not yet billed)
  if (includeAllUnbilled) {
    const [medItems] = await conn.query(
      `SELECT pi.PrescriptionItemID, m.MedicineName, pi.Quantity, pi.UnitPrice, pr.PrescriptionCode
       FROM PrescriptionItems pi
       JOIN Prescriptions pr ON pr.PrescriptionID = pi.PrescriptionID
       JOIN Medicines m ON m.MedicineID = pi.MedicineID
       WHERE pr.PatientID = ?
         AND pr.DispenseStatus <> 'Cancelled'
         AND NOT EXISTS (
           SELECT 1 FROM BillItems bi
           WHERE bi.ItemType = 'Medicine' AND bi.ReferenceID = pi.PrescriptionItemID
         )`,
      [patientId]
    );
    for (const mi of medItems) {
      const unit = roundMoney(mi.UnitPrice);
      const total = roundMoney(unit * mi.Quantity);
      medicineCharges += total;
      items.push({
        itemType: 'Medicine',
        referenceId: mi.PrescriptionItemID,
        description: `${mi.MedicineName} (${mi.PrescriptionCode})`,
        quantity: mi.Quantity,
        unitPrice: unit,
        totalPrice: total,
      });
    }
  }

  // 3. Laboratory test charges (not yet billed)
  if (includeAllUnbilled) {
    const [tests] = await conn.query(
      `SELECT pt.PatientTestID, pt.LabOrderCode, lt.TestName, pt.TestFee
       FROM PatientTests pt
       JOIN LabTests lt ON lt.LabTestID = pt.LabTestID
       WHERE pt.PatientID = ?
         AND NOT EXISTS (
           SELECT 1 FROM BillItems bi
           WHERE bi.ItemType = 'Lab Test' AND bi.ReferenceID = pt.PatientTestID
         )`,
      [patientId]
    );
    for (const t of tests) {
      const fee = roundMoney(t.TestFee);
      labCharges += fee;
      items.push({
        itemType: 'Lab Test',
        referenceId: t.PatientTestID,
        description: `Lab Test - ${t.TestName} (${t.LabOrderCode})`,
        quantity: 1,
        unitPrice: fee,
        totalPrice: fee,
      });
    }
  }

  // 4. Room & Admission charges
  if (admissionId) {
    const [adms] = await conn.query(
      `SELECT ad.AdmissionID, ad.AdmissionCode, ad.AdmissionCharge,
              ad.AdmissionDate, ad.DischargeDate,
              r.RoomNumber, r.RoomType, r.ChargePerDay, b.BedNumber,
              GREATEST(1, DATEDIFF(COALESCE(ad.DischargeDate, NOW()), ad.AdmissionDate)) AS StayDays
       FROM Admissions ad
       JOIN Beds b ON b.BedID = ad.BedID
       JOIN Rooms r ON r.RoomID = b.RoomID
       WHERE ad.AdmissionID = ? AND ad.PatientID = ?
       LIMIT 1`,
      [admissionId, patientId]
    );
    if (adms.length > 0) {
      const adm = adms[0];
      const [roomBilled] = await conn.query(
        `SELECT BillItemID FROM BillItems WHERE ItemType = 'Room' AND ReferenceID = ? LIMIT 1`,
        [adm.AdmissionID]
      );
      if (roomBilled.length === 0) {
        const rate = roundMoney(adm.ChargePerDay);
        const days = Number(adm.StayDays);
        const rc = roundMoney(rate * days);
        roomCharges += rc;
        items.push({
          itemType: 'Room',
          referenceId: adm.AdmissionID,
          description: `${adm.RoomType} - Room ${adm.RoomNumber} / Bed ${adm.BedNumber} (${days} day${days > 1 ? 's' : ''})`,
          quantity: days,
          unitPrice: rate,
          totalPrice: rc,
        });
      }

      const [admBilled] = await conn.query(
        `SELECT BillItemID FROM BillItems WHERE ItemType = 'Admission' AND ReferenceID = ? LIMIT 1`,
        [adm.AdmissionID]
      );
      if (admBilled.length === 0) {
        const ac = roundMoney(adm.AdmissionCharge);
        if (ac > 0) {
          admissionCharges += ac;
          items.push({
            itemType: 'Admission',
            referenceId: adm.AdmissionID,
            description: `Admission Charge (${adm.AdmissionCode})`,
            quantity: 1,
            unitPrice: ac,
            totalPrice: ac,
          });
        }
      }
    }
  }

  // 5. Additional hospital charges
  const extra = roundMoney(additionalCharges || 0);
  if (extra > 0) {
    items.push({
      itemType: 'Additional',
      referenceId: null,
      description: 'Additional Hospital / Nursing Charges',
      quantity: 1,
      unitPrice: extra,
      totalPrice: extra,
    });
  }

  consultationCharges = roundMoney(consultationCharges);
  medicineCharges = roundMoney(medicineCharges);
  labCharges = roundMoney(labCharges);
  roomCharges = roundMoney(roomCharges);
  admissionCharges = roundMoney(admissionCharges);
  const subtotal = roundMoney(
    consultationCharges + medicineCharges + labCharges + roomCharges + admissionCharges + extra
  );

  return {
    consultationCharges,
    medicineCharges,
    labCharges,
    roomCharges,
    admissionCharges,
    additionalCharges: extra,
    subtotal,
    items,
  };
}

async function previewBill(params) {
  const conn = await pool.getConnection();
  try {
    return await calculateCharges(conn, params);
  } finally {
    conn.release();
  }
}

async function listBills({ search, status, patientId, limit = 10, offset = 0, all = false }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(b.InvoiceNumber LIKE ? OR p.FullName LIKE ? OR p.PatientCode LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (status) {
    conditions.push('b.PaymentStatus = ?');
    params.push(status);
  }
  if (patientId) {
    conditions.push('b.PatientID = ?');
    params.push(Number(patientId));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM Billing b
     JOIN Patients p ON p.PatientID = b.PatientID
     ${where}`,
    params
  );

  let sql = `
    SELECT b.*,
           p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone,
           ad.AdmissionCode, a.AppointmentCode
    FROM Billing b
    JOIN Patients p ON p.PatientID = b.PatientID
    LEFT JOIN Admissions ad ON ad.AdmissionID = b.AdmissionID
    LEFT JOIN Appointments a ON a.AppointmentID = b.AppointmentID
    ${where}
    ORDER BY b.BillDate DESC, b.BillID DESC
  `;
  const queryParams = [...params];
  if (!all) {
    sql += ' LIMIT ? OFFSET ?';
    queryParams.push(limit, offset);
  }

  const [rows] = await pool.query(sql, queryParams);
  return { rows, total: countRows[0].total };
}

async function findBillById(billId) {
  const [rows] = await pool.query(
    `SELECT b.*,
            p.FullName AS PatientName, p.PatientCode, p.Phone AS PatientPhone,
            p.Email AS PatientEmail, p.Address AS PatientAddress, p.Gender, p.BloodGroup,
            ad.AdmissionCode, ad.AdmissionDate, ad.DischargeDate,
            a.AppointmentCode,
            u.FullName AS CreatedByName
     FROM Billing b
     JOIN Patients p ON p.PatientID = b.PatientID
     LEFT JOIN Admissions ad ON ad.AdmissionID = b.AdmissionID
     LEFT JOIN Appointments a ON a.AppointmentID = b.AppointmentID
     LEFT JOIN Users u ON u.UserID = b.CreatedBy
     WHERE b.BillID = ?
     LIMIT 1`,
    [billId]
  );
  if (rows.length === 0) return null;

  const [items] = await pool.query(
    `SELECT * FROM BillItems WHERE BillID = ? ORDER BY BillItemID ASC`,
    [billId]
  );
  const [payments] = await pool.query(
    `SELECT pay.*, u.FullName AS ReceivedByName
     FROM Payments pay
     LEFT JOIN Users u ON u.UserID = pay.ReceivedBy
     WHERE pay.BillID = ?
     ORDER BY pay.PaymentDate DESC`,
    [billId]
  );
  rows[0].items = items;
  rows[0].payments = payments;
  return rows[0];
}

async function generateBill({ patientId, admissionId, appointmentId, additionalCharges = 0, discount = 0, customItems = [], notes, createdBy }) {
  return withTransaction(async (conn) => {
    const [pat] = await conn.query(`SELECT PatientID FROM Patients WHERE PatientID = ? LIMIT 1`, [patientId]);
    if (pat.length === 0) {
      throw new AppError('Patient not found.', 404);
    }

    const calc = await calculateCharges(conn, {
      patientId,
      admissionId: admissionId || null,
      appointmentId: appointmentId || null,
      additionalCharges,
      includeAllUnbilled: true,
    });

    // Optional manual additional line items (validated server-side)
    let extraTotal = 0;
    for (const ci of customItems || []) {
      const qty = Number(ci.quantity) || 1;
      const unit = roundMoney(ci.unitPrice || 0);
      if (qty <= 0 || unit < 0 || !ci.description) {
        throw new AppError('Invalid custom bill item.', 400);
      }
      const lineTotal = roundMoney(qty * unit);
      extraTotal += lineTotal;
      calc.items.push({
        itemType: 'Additional',
        referenceId: null,
        description: String(ci.description).trim(),
        quantity: qty,
        unitPrice: unit,
        totalPrice: lineTotal,
      });
    }

    const finalAdditional = roundMoney(calc.additionalCharges + extraTotal);
    const subtotal = roundMoney(calc.subtotal + extraTotal);
    const safeDiscount = roundMoney(discount || 0);

    if (subtotal <= 0) {
      throw new AppError(
        'No billable charges found for this patient. Add consultations, medicines, lab tests, admission, or additional charges first.',
        400
      );
    }
    if (safeDiscount < 0 || safeDiscount > subtotal) {
      throw new AppError('Discount must be between 0 and the subtotal amount.', 400);
    }

    const finalAmount = roundMoney(subtotal - safeDiscount);
    const invoiceNumber = await generateCode(conn, 'Billing', 'InvoiceNumber', 'INV', true);

    const [result] = await conn.query(
      `INSERT INTO Billing
       (InvoiceNumber, PatientID, AdmissionID, AppointmentID,
        ConsultationCharges, MedicineCharges, LabCharges, RoomCharges, AdmissionCharges, AdditionalCharges,
        Subtotal, Discount, FinalAmount, PaidAmount, PendingAmount, PaymentStatus, Notes, CreatedBy)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      [
        invoiceNumber,
        patientId,
        admissionId || null,
        appointmentId || null,
        calc.consultationCharges,
        calc.medicineCharges,
        calc.labCharges,
        calc.roomCharges,
        calc.admissionCharges,
        finalAdditional,
        subtotal,
        safeDiscount,
        finalAmount,
        finalAmount,
        finalAmount === 0 ? 'Paid' : 'Pending',
        notes || null,
        createdBy || null,
      ]
    );
    const billId = result.insertId;

    for (const item of calc.items) {
      await conn.query(
        `INSERT INTO BillItems (BillID, ItemType, ReferenceID, Description, Quantity, UnitPrice, TotalPrice)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [billId, item.itemType, item.referenceId, item.description, item.quantity, item.unitPrice, item.totalPrice]
      );
    }

    return billId;
  }).then((billId) => findBillById(billId));
}

async function recordPayment({ billId, amount, paymentMethod, transactionReference, notes, receivedBy }) {
  return withTransaction(async (conn) => {
    const [bills] = await conn.query(`SELECT * FROM Billing WHERE BillID = ? FOR UPDATE`, [billId]);
    if (bills.length === 0) {
      throw new AppError('Bill/Invoice not found.', 404);
    }
    const bill = bills[0];
    if (bill.PaymentStatus === 'Paid' || Number(bill.PendingAmount) <= 0) {
      throw new AppError('This invoice has already been fully paid.', 400);
    }

    const payAmount = roundMoney(amount);
    if (payAmount <= 0) {
      throw new AppError('Payment amount must be greater than zero.', 400);
    }
    if (payAmount > roundMoney(bill.PendingAmount)) {
      throw new AppError(`Payment amount exceeds pending balance (${Number(bill.PendingAmount).toFixed(2)}).`, 400);
    }

    const receiptNumber = await generateCode(conn, 'Payments', 'ReceiptNumber', 'RCP', true);
    await conn.query(
      `INSERT INTO Payments
       (ReceiptNumber, BillID, PatientID, Amount, PaymentMethod, TransactionReference, Notes, ReceivedBy)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        receiptNumber,
        billId,
        bill.PatientID,
        payAmount,
        paymentMethod,
        transactionReference || null,
        notes || null,
        receivedBy || null,
      ]
    );

    const newPaid = roundMoney(Number(bill.PaidAmount) + payAmount);
    const newPending = roundMoney(Math.max(0, Number(bill.FinalAmount) - newPaid));
    const newStatus = newPending <= 0 ? 'Paid' : newPaid > 0 ? 'Partially Paid' : 'Pending';

    await conn.query(
      `UPDATE Billing SET PaidAmount = ?, PendingAmount = ?, PaymentStatus = ? WHERE BillID = ?`,
      [newPaid, newPending, newStatus, billId]
    );

    return billId;
  }).then((id) => findBillById(id));
}

async function listPayments({ search, paymentMethod, billId, limit = 10, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(pay.ReceiptNumber LIKE ? OR b.InvoiceNumber LIKE ? OR p.FullName LIKE ? OR pay.TransactionReference LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (paymentMethod) {
    conditions.push('pay.PaymentMethod = ?');
    params.push(paymentMethod);
  }
  if (billId) {
    conditions.push('pay.BillID = ?');
    params.push(Number(billId));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM Payments pay
     JOIN Billing b ON b.BillID = pay.BillID
     JOIN Patients p ON p.PatientID = pay.PatientID
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT pay.*,
            b.InvoiceNumber, b.FinalAmount, b.PaymentStatus,
            p.FullName AS PatientName, p.PatientCode,
            u.FullName AS ReceivedByName
     FROM Payments pay
     JOIN Billing b ON b.BillID = pay.BillID
     JOIN Patients p ON p.PatientID = pay.PatientID
     LEFT JOIN Users u ON u.UserID = pay.ReceivedBy
     ${where}
     ORDER BY pay.PaymentDate DESC, pay.PaymentID DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return { rows, total: countRows[0].total };
}

module.exports = {
  calculateCharges,
  previewBill,
  listBills,
  findBillById,
  generateBill,
  recordPayment,
  listPayments,
};
