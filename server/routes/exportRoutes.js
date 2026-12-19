const express = require('express');
const {
  exportCSV,
  exportFullBackup,
  restoreFullBackup,
} = require('../controllers/exportController');
const { protect } = require('../middleware/auth');
const { ipStrictLimiter } = require('../middleware/rateLimiter');
const { exportCsvQueryValidation, restoreValidation } = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.get('/csv', ipStrictLimiter, exportCsvQueryValidation, exportCSV);
router.get('/backup', ipStrictLimiter, exportFullBackup);
router.post('/restore', ipStrictLimiter, restoreValidation, restoreFullBackup);

module.exports = router;
