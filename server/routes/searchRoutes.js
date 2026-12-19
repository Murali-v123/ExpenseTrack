const express = require('express');
const { searchTransactions } = require('../controllers/searchController');
const { protect } = require('../middleware/auth');
const { searchQueryValidation } = require('../middleware/validation');

const router = express.Router();

router.use(protect);

router.get('/', searchQueryValidation, searchTransactions);

module.exports = router;
