const express = require('express');
const {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  updateOpeningBalance,
  updatePreferences,
  changePassword,
  deleteAccount,
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/logout', logout);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.put('/opening-balance', protect, updateOpeningBalance);
router.put('/preferences', protect, updatePreferences);
router.put('/change-password', protect, changePassword);
router.delete('/account', protect, deleteAccount);

module.exports = router;
