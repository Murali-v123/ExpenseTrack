const express = require('express');
const {
  getDashboardData,
  getDetailedAnalytics,
} = require('../controllers/analyticsController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/dashboard', getDashboardData);
router.get('/detailed', getDetailedAnalytics);

module.exports = router;
