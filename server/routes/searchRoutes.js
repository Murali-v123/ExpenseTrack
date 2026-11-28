const express = require('express');
const { searchTransactions } = require('../controllers/searchController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/', searchTransactions);

module.exports = router;
