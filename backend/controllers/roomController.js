const roomModel = require('../models/roomModel');
const { success, created, AppError } = require('../utils/response');
const { isNonEmptyString, isPositiveInt, isNonNegativeNumber, cleanStr } = require('../utils/validators');

const VALID_TYPES = ['General Ward', 'ICU', 'Private Room'];
const VALID_BED_STATUS = ['Available', 'Occupied', 'Maintenance'];

async function list(req, res) {
  const rooms = await roomModel.listRooms({
    search: cleanStr(req.query.search),
    roomType: VALID_TYPES.includes(req.query.roomType) ? req.query.roomType : null,
    status: ['Active', 'Maintenance'].includes(req.query.status) ? req.query.status : null,
  });
  return success(res, rooms, 'Rooms retrieved successfully.');
}

async function availableBeds(req, res) {
  const roomType = VALID_TYPES.includes(req.query.roomType) ? req.query.roomType : null;
  const beds = await roomModel.listAvailableBeds(roomType);
  return success(res, beds, 'Available beds retrieved successfully.');
}

async function create(req, res) {
  const roomNumber = cleanStr(req.body.roomNumber);
  const roomType = req.body.roomType;
  const bedCount = Number(req.body.bedCount);
  const chargePerDay = Number(req.body.chargePerDay);

  if (!isNonEmptyString(roomNumber)) throw new AppError('Room number is required.', 400);
  if (!VALID_TYPES.includes(roomType)) throw new AppError('Invalid room type.', 400);
  if (!isPositiveInt(bedCount) || bedCount > 50) throw new AppError('Bed count must be between 1 and 50.', 400);
  if (!isNonNegativeNumber(chargePerDay)) throw new AppError('Charge per day must be non-negative.', 400);

  const room = await roomModel.createRoom({
    roomNumber,
    roomType,
    floor: cleanStr(req.body.floor),
    bedCount,
    chargePerDay,
    description: cleanStr(req.body.description),
    status: req.body.status === 'Maintenance' ? 'Maintenance' : 'Active',
  });
  return created(res, room, 'Room and beds created successfully.');
}

async function update(req, res) {
  const id = Number(req.params.id);
  const roomNumber = cleanStr(req.body.roomNumber);
  const roomType = req.body.roomType;
  const chargePerDay = Number(req.body.chargePerDay);

  if (!isNonEmptyString(roomNumber)) throw new AppError('Room number is required.', 400);
  if (!VALID_TYPES.includes(roomType)) throw new AppError('Invalid room type.', 400);
  if (!isNonNegativeNumber(chargePerDay)) throw new AppError('Charge per day must be non-negative.', 400);

  const room = await roomModel.updateRoom(id, {
    roomNumber,
    roomType,
    floor: cleanStr(req.body.floor),
    chargePerDay,
    description: cleanStr(req.body.description),
    status: req.body.status === 'Maintenance' ? 'Maintenance' : 'Active',
  });
  if (!room) throw new AppError('Room not found.', 404);
  return success(res, room, 'Room updated successfully.');
}

async function addBed(req, res) {
  const roomId = Number(req.params.id);
  const bedNumber = cleanStr(req.body.bedNumber);
  if (!isNonEmptyString(bedNumber)) throw new AppError('Bed number is required.', 400);
  const bed = await roomModel.addBedToRoom(roomId, bedNumber);
  return created(res, bed, 'Bed added to room.');
}

async function updateBedStatus(req, res) {
  const bedId = Number(req.params.bedId);
  const { status } = req.body;
  if (!VALID_BED_STATUS.includes(status)) throw new AppError('Invalid bed status.', 400);
  const bed = await roomModel.updateBedStatus(bedId, status);
  if (!bed) throw new AppError('Bed not found.', 404);
  return success(res, bed, 'Bed status updated.');
}

async function remove(req, res) {
  const deleted = await roomModel.deleteRoom(Number(req.params.id));
  if (!deleted) throw new AppError('Room not found.', 404);
  return success(res, null, 'Room deleted successfully.');
}

module.exports = { list, availableBeds, create, update, addBed, updateBedStatus, remove };
