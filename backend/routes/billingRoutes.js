const express = require('express');
const router = express.Router();
const billingController = require('../controllers/billingController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/preview', authorize('Admin', 'Receptionist'), asyncHandler(billingController.preview));
router.get('/payments', authorize('Admin', 'Receptionist'), asyncHandler(billingController.listPayments));
router.post('/payments', authorize('Admin', 'Receptionist'), asyncHandler(billingController.recordPayment));

router.get('/', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(billingController.list));
router.get('/:id', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(billingController.getById));
router.post('/', authorize('Admin', 'Receptionist'), asyncHandler(billingController.create));
router.post('/:id/payments', authorize('Admin', 'Receptionist'), asyncHandler(billingController.recordPayment));

module.exports = router;
