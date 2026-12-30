const labModel = require('../models/labModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, isPositiveInt, isNonNegativeNumber, parsePagination, cleanStr } = require('../utils/validators');

const VALID_TEST_STATUS = ['Pending', 'In Progress', 'Completed'];

// Lab Tests Catalog
async function listTests(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const all = req.query.all === 'true';
  const { rows, total } = await labModel.listLabTests({
    search: cleanStr(req.query.search),
    category: cleanStr(req.query.category),
    includeInactive: req.query.includeInactive === 'true',
    all,
    limit,
    offset,
  });
  return success(res, rows, 'Lab tests retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function createTest(req, res) {
  const testName = cleanStr(req.body.testName);
  const category = cleanStr(req.body.category);
  const price = Number(req.body.price);

  if (!isNonEmptyString(testName)) throw new AppError('Test name is required.', 400);
  if (!isNonEmptyString(category)) throw new AppError('Category is required.', 400);
  if (!isNonNegativeNumber(price)) throw new AppError('Price must be a non-negative number.', 400);

  const test = await labModel.createLabTest({
    testName,
    category,
    description: cleanStr(req.body.description),
    normalRange: cleanStr(req.body.normalRange),
    unit: cleanStr(req.body.unit),
    price,
  });
  return created(res, test, 'Laboratory test added successfully.');
}

async function updateTest(req, res) {
  const id = Number(req.params.id);
  const testName = cleanStr(req.body.testName);
  const category = cleanStr(req.body.category);
  const price = Number(req.body.price);

  if (!isNonEmptyString(testName) || !isNonEmptyString(category)) {
    throw new AppError('Test name and category are required.', 400);
  }
  if (!isNonNegativeNumber(price)) throw new AppError('Price must be a non-negative number.', 400);

  const test = await labModel.updateLabTest(id, {
    testName,
    category,
    description: cleanStr(req.body.description),
    normalRange: cleanStr(req.body.normalRange),
    unit: cleanStr(req.body.unit),
    price,
    isActive: req.body.isActive,
  });
  if (!test) throw new AppError('Laboratory test not found.', 404);
  return success(res, test, 'Laboratory test updated successfully.');
}

async function removeTest(req, res) {
  const deleted = await labModel.deleteLabTest(Number(req.params.id));
  if (!deleted) throw new AppError('Laboratory test not found.', 404);
  return success(res, null, 'Laboratory test deleted successfully.');
}

// Patient Tests
async function listOrders(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const { rows, total } = await labModel.listPatientTests({
    search: cleanStr(req.query.search),
    status: VALID_TEST_STATUS.includes(req.query.status) ? req.query.status : null,
    patientId: req.query.patientId ? Number(req.query.patientId) : null,
    doctorId: req.query.doctorId ? Number(req.query.doctorId) : null,
    limit,
    offset,
  });
  return success(res, rows, 'Laboratory orders retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getOrderById(req, res) {
  const order = await labModel.findPatientTestById(Number(req.params.id));
  if (!order) throw new AppError('Lab order not found.', 404);
  return success(res, order);
}

async function assignOrder(req, res) {
  const patientId = Number(req.body.patientId);
  const labTestId = Number(req.body.labTestId);
  if (!isPositiveInt(patientId)) throw new AppError('Please select a valid patient.', 400);
  if (!isPositiveInt(labTestId)) throw new AppError('Please select a valid lab test.', 400);

  const doctorId =
    req.body.doctorId ? Number(req.body.doctorId) : req.user.doctorId || null;

  const order = await labModel.assignPatientTest({
    patientId,
    doctorId,
    consultationId: req.body.consultationId ? Number(req.body.consultationId) : null,
    labTestId,
    remarks: cleanStr(req.body.remarks),
  });
  return created(res, order, 'Lab test assigned to patient.');
}

async function updateOrderResult(req, res) {
  const id = Number(req.params.id);
  const status = req.body.status;
  if (status && !VALID_TEST_STATUS.includes(status)) {
    throw new AppError(`Invalid status. Must be one of: ${VALID_TEST_STATUS.join(', ')}.`, 400);
  }
  if (status === 'Completed' && !isNonEmptyString(req.body.resultValue)) {
    throw new AppError('Please enter a test result value before marking the test as Completed.', 400);
  }

  const updated = await labModel.updatePatientTestResult(id, {
    resultValue: cleanStr(req.body.resultValue),
    remarks: cleanStr(req.body.remarks),
    status,
  });
  if (!updated) throw new AppError('Lab order not found.', 404);
  return success(res, updated, 'Lab test result updated successfully.');
}

async function removeOrder(req, res) {
  const deleted = await labModel.deletePatientTest(Number(req.params.id));
  if (!deleted) throw new AppError('Lab order not found.', 404);
  return success(res, null, 'Lab order deleted successfully.');
}

module.exports = {
  listTests,
  createTest,
  updateTest,
  removeTest,
  listOrders,
  getOrderById,
  assignOrder,
  updateOrderResult,
  removeOrder,
};
