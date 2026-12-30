const express = require('express');
const router = express.Router();
const consultationController = require('../controllers/consultationController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(consultationController.list));
router.get('/:id', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(consultationController.getById));
router.post('/', authorize('Admin', 'Doctor'), asyncHandler(consultationController.create));
router.put('/:id', authorize('Admin', 'Doctor'), asyncHandler(consultationController.update));

module.exports = router;
