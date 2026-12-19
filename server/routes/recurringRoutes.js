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
const {
  createRecurringValidation,
  updateRecurringValidation,
  recordRecurringValidation,
  idParamValidation,
} = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.route('/')
  .post(createRecurringValidation, createRecurring)
  .get(getRecurring);

router.route('/:id')
  .put(updateRecurringValidation, updateRecurring)
  .delete(idParamValidation, deleteRecurring);

router.patch('/:id/toggle', idParamValidation, toggleRecurringStatus);
router.post('/:id/record', recordRecurringValidation, recordRecurringPayment);

module.exports = router;
