const express = require('express');
const { getCalendarData } = require('../controllers/calendarController');
const { protect } = require('../middleware/auth');
const { monthYearValidation } = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.get('/', monthYearValidation, getCalendarData);

module.exports = router;
