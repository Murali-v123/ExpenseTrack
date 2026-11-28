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

const router = express.Router();

router.use(protect);

router.route('/')
  .post(createGoal)
  .get(getGoals);

router.route('/:id')
  .get(getGoalById)
  .put(updateGoal)
  .delete(deleteGoal);

router.post('/:id/contribute', contributeToGoal);
router.post('/:id/withdraw', withdrawFromGoal);
router.patch('/:id/toggle-status', toggleGoalStatus);

module.exports = router;
