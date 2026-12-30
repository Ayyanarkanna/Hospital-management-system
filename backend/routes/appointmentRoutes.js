const express = require('express');
const router = express.Router();
const appointmentController = require('../controllers/appointmentController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', asyncHandler(appointmentController.list));
router.get('/:id', asyncHandler(appointmentController.getById));
router.post('/', authorize('Admin', 'Receptionist'), asyncHandler(appointmentController.create));
router.patch('/:id/status', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(appointmentController.updateStatus));
router.delete('/:id', authorize('Admin'), asyncHandler(appointmentController.remove));

module.exports = router;
