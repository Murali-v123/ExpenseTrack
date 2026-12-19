const express = require('express');
const {
  getCsrfToken,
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
const {
  registerValidation,
  loginValidation,
  updateProfileValidation,
  openingBalanceValidation,
  preferencesValidation,
  changePasswordValidation,
  deleteAccountValidation,
} = require('../middleware/validation');

const router = express.Router();

router.get('/csrf-token', getCsrfToken);
router.post('/register', [authLimiter, emailAuthLimiter, ...registerValidation], register);
router.post('/login', [authLimiter, emailAuthLimiter, ...loginValidation], login);
router.post('/logout', logout);
router.post('/logout-all', protect, logoutAll);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfileValidation, updateProfile);
router.put('/opening-balance', protect, openingBalanceValidation, updateOpeningBalance);
router.put('/preferences', protect, preferencesValidation, updatePreferences);
router.put('/change-password', protect, changePasswordValidation, changePassword);
router.delete('/account', protect, deleteAccountValidation, deleteAccount);

module.exports = router;
