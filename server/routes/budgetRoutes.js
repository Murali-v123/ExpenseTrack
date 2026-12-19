const express = require('express');
const { getBudget, setBudget } = require('../controllers/budgetController');
const { protect } = require('../middleware/auth');
const { monthYearValidation, setBudgetValidation } = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.route('/')
  .get(monthYearValidation, getBudget)
  .post(setBudgetValidation, setBudget);

module.exports = router;
