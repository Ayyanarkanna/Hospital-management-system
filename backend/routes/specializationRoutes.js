const express = require('express');
const router = express.Router();
const specializationController = require('../controllers/specializationController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', asyncHandler(specializationController.list));
router.post('/', authorize('Admin'), asyncHandler(specializationController.create));
router.put('/:id', authorize('Admin'), asyncHandler(specializationController.update));
router.delete('/:id', authorize('Admin'), asyncHandler(specializationController.remove));

module.exports = router;
