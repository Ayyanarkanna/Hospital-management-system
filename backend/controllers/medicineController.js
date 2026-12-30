const medicineModel = require('../models/medicineModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, isNonNegativeNumber, parsePagination, cleanStr, toMySQLDate } = require('../utils/validators');

function validateMedicine(body) {
  const medicineName = cleanStr(body.medicineName);
  const manufacturer = cleanStr(body.manufacturer);
  const stockQuantity = Number(body.stockQuantity);
  const reorderLevel = body.reorderLevel !== undefined ? Number(body.reorderLevel) : 10;
  const unitPrice = Number(body.unitPrice);
  const expiryDate = toMySQLDate(body.expiryDate);

  if (!isNonEmptyString(medicineName)) throw new AppError('Medicine name is required.', 400);
  if (!isNonEmptyString(manufacturer)) throw new AppError('Manufacturer is required.', 400);
  if (!Number.isInteger(stockQuantity) || stockQuantity < 0) {
    throw new AppError('Stock quantity must be a non-negative integer.', 400);
  }
  if (!Number.isInteger(reorderLevel) || reorderLevel < 0) {
    throw new AppError('Reorder level must be a non-negative integer.', 400);
  }
  if (!isNonNegativeNumber(unitPrice)) throw new AppError('Unit price must be a non-negative number.', 400);
  if (!expiryDate) throw new AppError('Valid expiry date is required.', 400);

  return {
    medicineName,
    genericName: cleanStr(body.genericName),
    category: cleanStr(body.category),
    stockQuantity,
    reorderLevel,
    unitPrice,
    expiryDate,
    manufacturer,
  };
}

async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query, 10);
  const all = req.query.all === 'true';
  const { rows, total } = await medicineModel.listMedicines({
    search: cleanStr(req.query.search),
    category: cleanStr(req.query.category),
    lowStock: req.query.lowStock,
    all,
    limit,
    offset,
  });

  return success(res, rows, 'Medicines retrieved successfully.', 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
}

async function getById(req, res) {
  const med = await medicineModel.findById(Number(req.params.id));
  if (!med) throw new AppError('Medicine not found.', 404);
  return success(res, med);
}

async function create(req, res) {
  const data = validateMedicine(req.body);
  const med = await medicineModel.createMedicine(data);
  return created(res, med, 'Medicine added successfully.');
}

async function update(req, res) {
  const id = Number(req.params.id);
  const data = validateMedicine(req.body);
  const med = await medicineModel.updateMedicine(id, data);
  if (!med) throw new AppError('Medicine not found.', 404);
  return success(res, med, 'Medicine updated successfully.');
}

async function remove(req, res) {
  const deleted = await medicineModel.deleteMedicine(Number(req.params.id));
  if (!deleted) throw new AppError('Medicine not found.', 404);
  return success(res, null, 'Medicine deleted successfully.');
}

module.exports = { list, getById, create, update, remove };
