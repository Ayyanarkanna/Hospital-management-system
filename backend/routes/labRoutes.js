const express = require('express');
const router = express.Router();
const labController = require('../controllers/labController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

// Lab Tests Catalog
router.get('/tests', asyncHandler(labController.listTests));
router.post('/tests', authorize('Admin'), asyncHandler(labController.createTest));
router.put('/tests/:id', authorize('Admin'), asyncHandler(labController.updateTest));
router.delete('/tests/:id', authorize('Admin'), asyncHandler(labController.removeTest));

// Patient Lab Orders & Results
router.get('/orders', asyncHandler(labController.listOrders));
router.get('/orders/:id', asyncHandler(labController.getOrderById));
router.post('/orders', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(labController.assignOrder));
router.put('/orders/:id', authorize('Admin', 'Doctor', 'Receptionist'), asyncHandler(labController.updateOrderResult));
router.delete('/orders/:id', authorize('Admin'), asyncHandler(labController.removeOrder));

module.exports = router;
