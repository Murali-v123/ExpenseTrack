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

const router = express.Router();

router.use(protect); // All expense routes are user-protected

router.route('/')
  .post(createExpense)
  .get(getExpenses);

router.get('/summary', getExpenseSummary);

router.post('/:id/restore', restoreExpense);
router.delete('/:id/permanent', permanentDeleteExpense);

router.route('/:id')
  .get(getExpenseById)
  .put(updateExpense)
  .delete(deleteExpense);

module.exports = router;
