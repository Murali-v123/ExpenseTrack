const express = require('express');
const {
  getDashboardData,
  getDetailedAnalytics,
} = require('../controllers/analyticsController');
const { protect } = require('../middleware/auth');
const { monthYearValidation, detailedAnalyticsValidation } = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.get('/dashboard', monthYearValidation, getDashboardData);
router.get('/detailed', detailedAnalyticsValidation, getDetailedAnalytics);

module.exports = router;
