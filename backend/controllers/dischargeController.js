const dischargeModel = require('../models/dischargeModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, isPositiveInt, isNonNegativeNumber, parsePagination, cleanStr, toMySQLDateTime } = require('../utils/validators');

const VALID_CONDITIONS = ['Recovered', 'Improved', 'Stable', 'Referred', 'Other'];

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const { rows, total } = await dischargeModel.listDischarges({
    search: cleanStr(req.query.search),
    patientId: req.query.patientId ? Number(req.query.patientId) : null,
    doctorId: req.query.doctorId ? Number(req.query.doctorId) : null,
    limit,
    offset,
  });

  return success(res, rows, 'Discharges retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getById(req, res) {
  const dis = await dischargeModel.findById(Number(req.params.id));
  if (!dis) throw new AppError('Discharge record not found.', 404);
  return success(res, dis);
}

async function create(req, res) {
  const admissionId = Number(req.body.admissionId);
  const finalDiagnosis = cleanStr(req.body.finalDiagnosis);
  const treatmentSummary = cleanStr(req.body.treatmentSummary);
  const conditionAtDischarge = req.body.conditionAtDischarge || 'Recovered';
  const additionalCharges = req.body.additionalCharges !== undefined ? Number(req.body.additionalCharges) : 0;
  const discount = req.body.discount !== undefined ? Number(req.body.discount) : 0;

  if (!isPositiveInt(admissionId)) throw new AppError('Please select an active admission.', 400);
  if (!isNonEmptyString(finalDiagnosis)) throw new AppError('Final diagnosis is required.', 400);
  if (!isNonEmptyString(treatmentSummary)) throw new AppError('Treatment summary is required.', 400);
  if (!VALID_CONDITIONS.includes(conditionAtDischarge)) throw new AppError('Invalid discharge condition.', 400);
  if (!isNonNegativeNumber(additionalCharges)) throw new AppError('Additional charges must be non-negative.', 400);
  if (!isNonNegativeNumber(discount)) throw new AppError('Discount must be non-negative.', 400);

  const dis = await dischargeModel.createDischarge({
    admissionId,
    dischargeDate: toMySQLDateTime(req.body.dischargeDate),
    finalDiagnosis,
    treatmentSummary,
    dischargeInstructions: cleanStr(req.body.dischargeInstructions),
    conditionAtDischarge,
    generateFinalBill: req.body.generateFinalBill !== false,
    additionalCharges,
    discount,
    dischargedBy: req.user.userId,
  });

  return created(res, dis, 'Patient discharged, bed released, and summary recorded successfully.');
}

module.exports = { list, getById, create };
