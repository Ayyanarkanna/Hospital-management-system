const express = require('express');
const router = express.Router();
const dischargeController = require('../controllers/dischargeController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(dischargeController.list));
router.get('/:id', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(dischargeController.getById));
router.post('/', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(dischargeController.create));

module.exports = router;
