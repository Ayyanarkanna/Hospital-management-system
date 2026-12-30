const express = require('express');
const router = express.Router();
const medicineController = require('../controllers/medicineController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', asyncHandler(medicineController.list));
router.get('/:id', asyncHandler(medicineController.getById));
router.post('/', authorize('Admin'), asyncHandler(medicineController.create));
router.put('/:id', authorize('Admin'), asyncHandler(medicineController.update));
router.delete('/:id', authorize('Admin'), asyncHandler(medicineController.remove));

module.exports = router;
