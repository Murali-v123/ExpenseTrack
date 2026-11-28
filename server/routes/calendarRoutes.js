const express = require('express');
const { getCalendarData } = require('../controllers/calendarController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/', getCalendarData);

module.exports = router;
