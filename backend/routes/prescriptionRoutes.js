const express = require('express');
const router = express.Router();
const prescriptionController = require('../controllers/prescriptionController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(prescriptionController.list));
router.get('/:id', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(prescriptionController.getById));
router.post('/', authorize('Admin', 'Doctor'), asyncHandler(prescriptionController.create));
router.post('/:id/dispense', authorize('Admin', 'Receptionist'), asyncHandler(prescriptionController.dispense));
router.patch('/:id/cancel', authorize('Admin', 'Doctor'), asyncHandler(prescriptionController.cancel));

module.exports = router;
