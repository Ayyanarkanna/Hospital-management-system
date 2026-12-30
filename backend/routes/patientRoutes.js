const express = require('express');
const router = express.Router();
const patientController = require('../controllers/patientController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(patientController.list));
router.get('/:id', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(patientController.getById));
router.get('/:id/history', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(patientController.getHistory));
router.post('/', authorize('Admin', 'Receptionist'), asyncHandler(patientController.create));
router.put('/:id', authorize('Admin', 'Receptionist'), asyncHandler(patientController.update));
router.delete('/:id', authorize('Admin'), asyncHandler(patientController.remove));

module.exports = router;
