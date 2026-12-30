const express = require('express');
const router = express.Router();
const doctorController = require('../controllers/doctorController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', asyncHandler(doctorController.list));
router.get('/:id', asyncHandler(doctorController.getById));
router.post('/', authorize('Admin'), asyncHandler(doctorController.create));
router.put('/:id', authorize('Admin'), asyncHandler(doctorController.update));
router.delete('/:id', authorize('Admin'), asyncHandler(doctorController.remove));

module.exports = router;
