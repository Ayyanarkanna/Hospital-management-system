const prescriptionModel = require('../models/prescriptionModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, isPositiveInt, parsePagination, cleanStr } = require('../utils/validators');

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  let doctorId = req.query.doctorId ? Number(req.query.doctorId) : null;
  if (req.user.role === 'Doctor' && req.user.doctorId) {
    doctorId = req.user.doctorId;
  }

  const { rows, total } = await prescriptionModel.listPrescriptions({
    search: cleanStr(req.query.search),
    status: ['Pending', 'Dispensed', 'Cancelled'].includes(req.query.status) ? req.query.status : null,
    doctorId,
    patientId: req.query.patientId ? Number(req.query.patientId) : null,
    limit,
    offset,
  });

  return success(res, rows, 'Prescriptions retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getById(req, res) {
  const pr = await prescriptionModel.findById(Number(req.params.id));
  if (!pr) throw new AppError('Prescription not found.', 404);
  return success(res, pr);
}

async function create(req, res) {
  const consultationId = Number(req.body.consultationId);
  const items = Array.isArray(req.body.items) ? req.body.items : [];

  if (!isPositiveInt(consultationId)) {
    throw new AppError('Please select a valid consultation.', 400);
  }
  if (items.length === 0) {
    throw new AppError('Please add at least one medicine to the prescription.', 400);
  }

  const validatedItems = items.map((item, idx) => {
    const medicineId = Number(item.medicineId);
    const dosage = cleanStr(item.dosage);
    const frequency = cleanStr(item.frequency);
    const durationDays = Number(item.durationDays);
    const quantity = Number(item.quantity);

    if (!isPositiveInt(medicineId)) throw new AppError(`Item #${idx + 1}: Please select a valid medicine.`, 400);
    if (!isNonEmptyString(dosage)) throw new AppError(`Item #${idx + 1}: Dosage is required.`, 400);
    if (!isNonEmptyString(frequency)) throw new AppError(`Item #${idx + 1}: Frequency is required.`, 400);
    if (!isPositiveInt(durationDays)) throw new AppError(`Item #${idx + 1}: Duration days must be a positive integer.`, 400);
    if (!isPositiveInt(quantity)) throw new AppError(`Item #${idx + 1}: Quantity must be a positive integer.`, 400);

    return {
      medicineId,
      dosage,
      frequency,
      durationDays,
      quantity,
      instructions: cleanStr(item.instructions),
    };
  });

  const pr = await prescriptionModel.createPrescription({
    consultationId,
    generalInstructions: cleanStr(req.body.generalInstructions),
    items: validatedItems,
    dispenseNow: Boolean(req.body.dispenseNow),
    userId: req.user.userId,
  });

  return created(res, pr, req.body.dispenseNow ? 'Prescription created and dispensed.' : 'Prescription created successfully.');
}

async function dispense(req, res) {
  const pr = await prescriptionModel.dispensePrescription(Number(req.params.id), req.user.userId);
  return success(res, pr, 'Prescription dispensed and medicine stock updated.');
}

async function cancel(req, res) {
  const pr = await prescriptionModel.cancelPrescription(Number(req.params.id));
  if (!pr) throw new AppError('Prescription not found.', 404);
  return success(res, pr, 'Prescription cancelled.');
}

module.exports = { list, getById, create, dispense, cancel };
