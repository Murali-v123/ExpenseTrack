const express = require('express');
const {
  createRecurring,
  getRecurring,
  updateRecurring,
  toggleRecurringStatus,
  deleteRecurring,
  recordRecurringPayment,
} = require('../controllers/recurringController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.route('/')
  .post(createRecurring)
  .get(getRecurring);

router.route('/:id')
  .put(updateRecurring)
  .delete(deleteRecurring);

router.patch('/:id/toggle', toggleRecurringStatus);
router.post('/:id/record', recordRecurringPayment);

module.exports = router;
