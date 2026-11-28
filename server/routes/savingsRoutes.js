const express = require('express');
const {
  createDeposit,
  createWithdrawal,
  getSavingsBalance,
  getSavingsHistory,
  deleteSavingsRecord,
} = require('../controllers/savingsController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.post('/deposit', createDeposit);
router.post('/withdraw', createWithdrawal);
router.get('/balance', getSavingsBalance);
router.get('/history', getSavingsHistory);
router.delete('/:id', deleteSavingsRecord);

module.exports = router;
