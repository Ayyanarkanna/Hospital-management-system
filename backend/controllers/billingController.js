const billingModel = require('../models/billingModel');
const { success, created, AppError } = require('../utils/response');
const { isPositiveInt, isNonNegativeNumber, isPositiveNumber, parsePagination, cleanStr } = require('../utils/validators');

const VALID_PAY_STATUS = ['Pending', 'Partially Paid', 'Paid'];
const VALID_METHODS = ['Cash', 'UPI', 'Card', 'Net Banking'];

async function preview(req, res) {
  const patientId = Number(req.query.patientId);
  if (!isPositiveInt(patientId)) throw new AppError('Valid patientId is required.', 400);
  const admissionId = req.query.admissionId ? Number(req.query.admissionId) : null;
  const appointmentId = req.query.appointmentId ? Number(req.query.appointmentId) : null;
  const additionalCharges = req.query.additionalCharges ? Number(req.query.additionalCharges) : 0;

  if (!isNonNegativeNumber(additionalCharges)) {
    throw new AppError('Additional charges must be non-negative.', 400);
  }

  const calc = await billingModel.previewBill({
    patientId,
    admissionId,
    appointmentId,
    additionalCharges,
    includeAllUnbilled: true,
  });
  return success(res, calc, 'Bill charges calculated.');
}

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const all = req.query.all === 'true';
  const { rows, total } = await billingModel.listBills({
    search: cleanStr(req.query.search),
    status: VALID_PAY_STATUS.includes(req.query.status) ? req.query.status : null,
    patientId: req.query.patientId ? Number(req.query.patientId) : null,
    limit,
    offset,
    all,
  });

  return success(res, rows, 'Bills retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getById(req, res) {
  const bill = await billingModel.findBillById(Number(req.params.id));
  if (!bill) throw new AppError('Invoice not found.', 404);
  return success(res, bill);
}

async function create(req, res) {
  const patientId = Number(req.body.patientId);
  const additionalCharges = req.body.additionalCharges !== undefined ? Number(req.body.additionalCharges) : 0;
  const discount = req.body.discount !== undefined ? Number(req.body.discount) : 0;

  if (!isPositiveInt(patientId)) throw new AppError('Please select a valid patient.', 400);
  if (!isNonNegativeNumber(additionalCharges)) throw new AppError('Additional charges must be non-negative.', 400);
  if (!isNonNegativeNumber(discount)) throw new AppError('Discount must be non-negative.', 400);

  const bill = await billingModel.generateBill({
    patientId,
    admissionId: req.body.admissionId ? Number(req.body.admissionId) : null,
    appointmentId: req.body.appointmentId ? Number(req.body.appointmentId) : null,
    additionalCharges,
    discount,
    customItems: Array.isArray(req.body.customItems) ? req.body.customItems : [],
    notes: cleanStr(req.body.notes),
    createdBy: req.user.userId,
  });

  return created(res, bill, 'Invoice generated successfully.');
}

async function recordPayment(req, res) {
  const billId = Number(req.body.billId || req.params.id);
  const amount = Number(req.body.amount);
  const paymentMethod = req.body.paymentMethod;

  if (!isPositiveInt(billId)) throw new AppError('Please select a valid invoice.', 400);
  if (!isPositiveNumber(amount)) throw new AppError('Payment amount must be greater than zero.', 400);
  if (!VALID_METHODS.includes(paymentMethod)) {
    throw new AppError(`Invalid payment method. Choose from: ${VALID_METHODS.join(', ')}.`, 400);
  }

  const bill = await billingModel.recordPayment({
    billId,
    amount,
    paymentMethod,
    transactionReference: cleanStr(req.body.transactionReference),
    notes: cleanStr(req.body.notes),
    receivedBy: req.user.userId,
  });

  return created(res, bill, 'Payment recorded successfully.');
}

async function listPayments(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const { rows, total } = await billingModel.listPayments({
    search: cleanStr(req.query.search),
    paymentMethod: VALID_METHODS.includes(req.query.paymentMethod) ? req.query.paymentMethod : null,
    billId: req.query.billId ? Number(req.query.billId) : null,
    limit,
    offset,
  });

  return success(res, rows, 'Payment history retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

module.exports = { preview, list, getById, create, recordPayment, listPayments };
