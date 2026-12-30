const express = require('express');
const router = express.Router();
const admissionController = require('../controllers/admissionController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', asyncHandler(admissionController.list));
router.get('/:id', asyncHandler(admissionController.getById));
router.post('/', authorize('Admin', 'Receptionist'), asyncHandler(admissionController.create));
router.put('/:id', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(admissionController.update));

module.exports = router;
