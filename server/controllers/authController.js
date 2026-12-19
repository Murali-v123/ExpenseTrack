const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');
const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { SavingsControl } = require('../models/SavingsControl');
const { Budget } = require('../models/Budget');
const { Recurring } = require('../models/Recurring');
const { Category } = require('../models/Category');
const csrfProtection = require('../middleware/csrf');

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

const getCookieFlags = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true' || isProduction,
    sameSite: process.env.COOKIE_SAMESITE || 'lax',
    path: '/',
  };
};

const serializeUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  currency: user.currency || 'INR',
  timezone: user.timezone || 'Asia/Kolkata',
  openingBalance: user.openingBalance || 0,
  dashboardPreferences: user.dashboardPreferences,
  reminders: user.reminders,
  createdAt: user.createdAt,
});

// Helper to create a server-side session, generate JWT with jti, and set secure cookies
const sendTokenResponse = async (user, statusCode, req, res, message = 'Success') => {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }

  const jti = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await Session.create({
    userId: user._id,
    jti,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 256) : '',
    isRevoked: false,
    expiresAt,
  });

  const token = jwt.sign(
    {
      id: user._id,
      tokenVersion: user.tokenVersion !== undefined ? user.tokenVersion : 0,
      jti,
    },
    jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: process.env.JWT_EXPIRES_IN || '30d',
    }
  );

  const cookieOptions = {
    expires: expiresAt,
    ...getCookieFlags(),
  };

  csrfProtection.issueCsrfCookie(res);

  res.status(statusCode).cookie('token', token, cookieOptions).json({
    success: true,
    message,
    user: serializeUser(user),
  });
};

// @desc    Issue CSRF double-submit cookie
// @route   GET /api/auth/csrf-token
// @access  Public
const getCsrfToken = (req, res) => {
  csrfProtection.issueCsrfCookie(res);
  res.status(200).json({ success: true });
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res, next) => {
  try {
    const { name, email, password, confirmPassword, currency, openingBalance, timezone } = req.body;

    if (typeof name !== 'string' || typeof email !== 'string' || !name.trim() || !email.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email and password',
      });
    }

    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: 'Password must be between 8 and 128 characters',
      });
    }

    if (confirmPassword !== undefined && confirmPassword !== '' && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      // Non-disclosing conflict response to prevent account enumeration
      return res.status(400).json({
        success: false,
        message: 'Unable to complete registration with the provided details.',
      });
    }

    const initialOpeningBalance =
      openingBalance !== undefined && !isNaN(Number(openingBalance)) && Number(openingBalance) >= 0
        ? Math.round(Number(openingBalance) * 100) / 100
        : 0;

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash: password,
      currency: currency || 'INR',
      timezone: timezone || 'Asia/Kolkata',
      tokenVersion: 0,
      openingBalance: initialOpeningBalance,
    });

    await sendTokenResponse(user, 201, req, res, 'Account registered successfully');
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Unable to complete registration with the provided details.',
      });
    }
    next(error);
  }
};

// @desc    Log in existing user (with account lockout throttling)
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      return res.status(429).json({
        success: false,
        message: 'Account temporarily locked due to repeated failed login attempts. Please try again later.',
      });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const updates = { failedLoginAttempts: nextAttempts };
      if (nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
        updates.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      }
      await User.updateOne({ _id: user._id }, { $set: updates });

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    if (user.failedLoginAttempts > 0 || user.lockUntil) {
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      await user.save();
    }

    await sendTokenResponse(user, 200, req, res, 'Logged in successfully');
  } catch (error) {
    next(error);
  }
};

// @desc    Log out current session (revokes per-device jti and clears cookies)
// @route   POST /api/auth/logout
// @access  Public
const logout = async (req, res) => {
  let token = req.cookies && req.cookies.token;
  if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (token && process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS256'],
        ignoreExpiration: true,
      });
      if (decoded && decoded.jti) {
        await Session.updateOne(
          { jti: decoded.jti, isRevoked: false },
          { $set: { isRevoked: true, revokedAt: new Date() } }
        );
      }
    } catch {
      // Ignore invalid/forged tokens during logout cleanup
    }
  }

  const cookieFlags = getCookieFlags();
  res.cookie('token', 'none', { expires: new Date(Date.now() + 1000), ...cookieFlags });
  res.cookie('XSRF-TOKEN', '', { expires: new Date(Date.now() + 1000), ...cookieFlags, httpOnly: false });

  res.status(200).json({
    success: true,
    message: 'User logged out successfully',
  });
};

// @desc    Log out of all devices (increments tokenVersion + revokes all sessions)
// @route   POST /api/auth/logout-all
// @access  Private
const logoutAll = async (req, res, next) => {
  try {
    const userId = req.user._id;
    await Promise.all([
      User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } }),
      Session.updateMany(
        { userId, isRevoked: false },
        { $set: { isRevoked: true, revokedAt: new Date() } }
      ),
    ]);

    const cookieFlags = getCookieFlags();
    res.cookie('token', 'none', { expires: new Date(Date.now() + 1000), ...cookieFlags });
    res.cookie('XSRF-TOKEN', '', { expires: new Date(Date.now() + 1000), ...cookieFlags, httpOnly: false });

    res.status(200).json({
      success: true,
      message: 'Logged out of all devices successfully',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get currently logged in user
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  if (!req.cookies || !req.cookies['XSRF-TOKEN']) {
    csrfProtection.issueCsrfCookie(res);
  }
  res.status(200).json({
    success: true,
    user: req.user,
  });
};

// @desc    Update user profile (name, currency, opening balance, timezone)
// @route   PUT /api/auth/profile
// @access  Private
const updateProfile = async (req, res, next) => {
  try {
    const { name, email, currency, openingBalance, timezone } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (typeof name === 'string' && name.trim()) user.name = name.trim();
    if (typeof currency === 'string' && currency.trim()) user.currency = currency.toUpperCase().trim();
    if (typeof timezone === 'string' && timezone.trim()) user.timezone = timezone.trim();

    if (openingBalance !== undefined) {
      const num = Number(openingBalance);
      if (isNaN(num) || num < 0) {
        return res.status(400).json({
          success: false,
          message: 'Opening balance must be a non-negative number (0 or greater)',
        });
      }
      user.openingBalance = Math.round(num * 100) / 100;
    }

    if (typeof email === 'string' && email.toLowerCase().trim() !== user.email) {
      const normalizedEmail = email.toLowerCase().trim();
      const emailExists = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'Unable to update email with the provided value.',
        });
      }
      user.email = normalizedEmail;
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user opening / starting balance
// @route   PUT /api/auth/opening-balance
// @access  Private
const updateOpeningBalance = async (req, res, next) => {
  try {
    const { openingBalance } = req.body;
    const num = Number(openingBalance);
    if (isNaN(num) || num < 0) {
      return res.status(400).json({
        success: false,
        message: 'Opening balance must be a valid number of 0 or greater',
      });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.openingBalance = Math.round(num * 100) / 100;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Opening balance updated successfully',
      openingBalance: user.openingBalance,
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update dashboard preferences & reminders
// @route   PUT /api/auth/preferences
// @access  Private
const updatePreferences = async (req, res, next) => {
  try {
    const { dashboardPreferences, reminders } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (dashboardPreferences && typeof dashboardPreferences === 'object') {
      user.dashboardPreferences = {
        ...user.dashboardPreferences.toObject(),
        ...dashboardPreferences,
      };
    }

    if (reminders && typeof reminders === 'object') {
      user.reminders = {
        ...user.reminders.toObject(),
        ...reminders,
      };
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Preferences saved successfully',
      dashboardPreferences: user.dashboardPreferences,
      reminders: user.reminders,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Change user password (revokes all prior sessions + re-issues current session)
// @route   PUT /api/auth/change-password
// @access  Private
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmNewPassword } = req.body;

    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Please provide current and new password',
      });
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({
        success: false,
        message: 'New password must be between 8 and 128 characters',
      });
    }

    if (confirmNewPassword && newPassword !== confirmNewPassword) {
      return res.status(400).json({
        success: false,
        message: 'New passwords do not match',
      });
    }

    const user = await User.findById(req.user._id);
    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    user.passwordHash = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    await Session.updateMany(
      { userId: user._id, isRevoked: false },
      { $set: { isRevoked: true, revokedAt: new Date() } }
    );

    await sendTokenResponse(user, 200, req, res, 'Password changed successfully');
  } catch (error) {
    next(error);
  }
};

// @desc    Permanently delete user account and ALL associated financial data
// @route   DELETE /api/auth/account
// @access  Private
const deleteAccount = async (req, res, next) => {
  try {
    const { confirmation } = req.body;
    const userId = req.user._id;

    if (confirmation !== 'DELETE') {
      return res.status(400).json({
        success: false,
        message: 'Please type "DELETE" to confirm permanent account deletion',
      });
    }

    await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });

    await Promise.all([
      Expense.deleteMany({ userId }),
      Income.deleteMany({ userId }),
      Savings.deleteMany({ userId }),
      SavingsGoal.deleteMany({ userId }),
      SavingsControl.deleteMany({ userId }),
      Budget.deleteMany({ userId }),
      Recurring.deleteMany({ userId }),
      Category.deleteMany({ userId }),
      Session.deleteMany({ userId }),
      User.deleteOne({ _id: userId }),
    ]);

    const cookieFlags = getCookieFlags();
    res.cookie('token', 'none', { expires: new Date(Date.now() + 1000), ...cookieFlags });
    res.cookie('XSRF-TOKEN', '', { expires: new Date(Date.now() + 1000), ...cookieFlags, httpOnly: false });

    res.status(200).json({
      success: true,
      message: 'Your account and all associated financial records have been permanently erased.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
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
};
