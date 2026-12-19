const express = require('express');
const {
  createExpense,
  getExpenses,
  getExpenseById,
  updateExpense,
  deleteExpense,
  restoreExpense,
  permanentDeleteExpense,
  getExpenseSummary,
} = require('../controllers/expenseController');
const { protect } = require('../middleware/auth');
const {
  createExpenseValidation,
  updateExpenseValidation,
  listTransactionsQueryValidation,
  idParamValidation,
} = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.route('/')
  .post(createExpenseValidation, createExpense)
  .get(listTransactionsQueryValidation, getExpenses);

router.get('/summary', listTransactionsQueryValidation, getExpenseSummary);

router.post('/:id/restore', idParamValidation, restoreExpense);
router.delete('/:id/permanent', idParamValidation, permanentDeleteExpense);

router.route('/:id')
  .get(idParamValidation, getExpenseById)
  .put(updateExpenseValidation, updateExpense)
  .delete(idParamValidation, deleteExpense);

module.exports = router;
