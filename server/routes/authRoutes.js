const express = require('express');
const {
  register,
  login,
  logout,
  logoutAll,
  getMe,
  updateProfile,
  updateOpeningBalance,
  updatePreferences,
  changePassword,
  deleteAccount,
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { authLimiter, emailAuthLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.post('/register', [authLimiter, emailAuthLimiter], register);
router.post('/login', [authLimiter, emailAuthLimiter], login);
router.post('/logout', logout);
router.post('/logout-all', protect, logoutAll);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.put('/opening-balance', protect, updateOpeningBalance);
router.put('/preferences', protect, updatePreferences);
router.put('/change-password', protect, changePassword);
router.delete('/account', protect, deleteAccount);

module.exports = router;
