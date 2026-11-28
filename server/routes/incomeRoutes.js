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

const router = express.Router();

router.use(protect);

router.route('/')
  .post(createIncome)
  .get(getIncomes);

router.get('/summary', getIncomeSummary);

router.post('/:id/restore', restoreIncome);
router.delete('/:id/permanent', permanentDeleteIncome);

router.route('/:id')
  .put(updateIncome)
  .delete(deleteIncome);

module.exports = router;
