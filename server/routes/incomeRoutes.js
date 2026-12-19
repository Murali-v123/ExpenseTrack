const express = require('express');
const {
  createIncome,
  getIncomes,
  updateIncome,
  deleteIncome,
  restoreIncome,
  permanentDeleteIncome,
  getIncomeSummary,
} = require('../controllers/incomeController');
const { protect } = require('../middleware/auth');
const {
  createIncomeValidation,
  updateIncomeValidation,
  listTransactionsQueryValidation,
  idParamValidation,
} = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.route('/')
  .post(createIncomeValidation, createIncome)
  .get(listTransactionsQueryValidation, getIncomes);

router.get('/summary', listTransactionsQueryValidation, getIncomeSummary);

router.post('/:id/restore', idParamValidation, restoreIncome);
router.delete('/:id/permanent', idParamValidation, permanentDeleteIncome);

router.route('/:id')
  .put(updateIncomeValidation, updateIncome)
  .delete(idParamValidation, deleteIncome);

module.exports = router;
