const express = require('express');
const {
  exportCSV,
  exportFullBackup,
  restoreFullBackup,
} = require('../controllers/exportController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/csv', exportCSV);
router.get('/backup', exportFullBackup);
router.post('/restore', restoreFullBackup);

module.exports = router;
