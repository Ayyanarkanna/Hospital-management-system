const express = require('express');
const router = express.Router();
const roomController = require('../controllers/roomController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', asyncHandler(roomController.list));
router.get('/available-beds', asyncHandler(roomController.availableBeds));
router.post('/', authorize('Admin'), asyncHandler(roomController.create));
router.put('/:id', authorize('Admin'), asyncHandler(roomController.update));
router.post('/:id/beds', authorize('Admin'), asyncHandler(roomController.addBed));
router.patch('/beds/:bedId/status', authorize('Admin', 'Receptionist'), asyncHandler(roomController.updateBedStatus));
router.delete('/:id', authorize('Admin'), asyncHandler(roomController.remove));

module.exports = router;
