const express = require('express');
const {
  createGoal,
  getGoals,
  getGoalById,
  updateGoal,
  deleteGoal,
  contributeToGoal,
  withdrawFromGoal,
  toggleGoalStatus,
} = require('../controllers/savingsGoalController');
const { protect } = require('../middleware/auth');
const {
  createGoalValidation,
  updateGoalValidation,
  goalTransferValidation,
  idParamValidation,
} = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.route('/')
  .post(createGoalValidation, createGoal)
  .get(getGoals);

router.route('/:id')
  .get(idParamValidation, getGoalById)
  .put(updateGoalValidation, updateGoal)
  .delete(idParamValidation, deleteGoal);

router.post('/:id/contribute', goalTransferValidation, contributeToGoal);
router.post('/:id/withdraw', goalTransferValidation, withdrawFromGoal);
router.patch('/:id/toggle-status', idParamValidation, toggleGoalStatus);

module.exports = router;
