const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const { authenticate } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(authenticate);
router.get('/stats', asyncHandler(dashboardController.getStats));

module.exports = router;
