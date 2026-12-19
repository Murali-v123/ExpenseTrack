const express = require('express');
const {
  createDeposit,
  createWithdrawal,
  getSavingsBalance,
  getSavingsHistory,
  deleteSavingsRecord,
} = require('../controllers/savingsController');
const { protect } = require('../middleware/auth');
const {
  savingsMutationValidation,
  savingsHistoryQueryValidation,
  idParamValidation,
} = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.post('/deposit', savingsMutationValidation, createDeposit);
router.post('/withdraw', savingsMutationValidation, createWithdrawal);
router.get('/balance', getSavingsBalance);
router.get('/history', savingsHistoryQueryValidation, getSavingsHistory);
router.delete('/:id', idParamValidation, deleteSavingsRecord);

module.exports = router;
