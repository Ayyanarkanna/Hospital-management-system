const express = require('express');
const router = express.Router();
const departmentController = require('../controllers/departmentController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);

router.get('/', asyncHandler(departmentController.list));
router.post('/', authorize('Admin'), asyncHandler(departmentController.create));
router.put('/:id', authorize('Admin'), asyncHandler(departmentController.update));
router.delete('/:id', authorize('Admin'), asyncHandler(departmentController.remove));

module.exports = router;
