const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { Budget } = require('../models/Budget');
const { Recurring } = require('../models/Recurring');
const { Category } = require('../models/Category');

// Helper to generate JWT and set secure HTTP-only cookie
// Phase 1.8 & Addendum 13: Tokens are never sent in response body
const sendTokenResponse = (user, statusCode, res, message = 'Success') => {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }

  const token = jwt.sign(
    {
      id: user._id,
      tokenVersion: user.tokenVersion !== undefined ? user.tokenVersion : 0,
    },
    jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: process.env.JWT_EXPIRES_IN || '30d',
    }
  );

  const isProduction = process.env.NODE_ENV === 'production';
  const cookieSameSite = process.env.COOKIE_SAMESITE || (isProduction ? 'lax' : 'lax');
  const cookieSecure = process.env.COOKIE_SECURE === 'true' || isProduction;

  const cookieOptions = {
    expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    httpOnly: true,
    secure: cookieSecure,
    sameSite: cookieSameSite,
    path: '/',
  };

  res.status(statusCode).cookie('token', token, cookieOptions).json({
    success: true,
    message,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      currency: user.currency || 'INR',
      timezone: user.timezone || 'Asia/Kolkata',
      openingBalance: user.openingBalance || 0,
      dashboardPreferences: user.dashboardPreferences,
      reminders: user.reminders,
      createdAt: user.createdAt,
    },
  });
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

    // Phase 1.4: Registration password policy: min 8, max 128 characters
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: 'Password must be between 8 and 128 characters',
      });
    }

    if (confirmPassword && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email already exists',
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

    sendTokenResponse(user, 201, res, 'Account registered successfully');
  } catch (error) {
    next(error);
  }
};

// @desc    Log in existing user
// @route   POST /api/auth/login
// @access  Public
// Note: Does NOT impose new registration password rules so legacy accounts are not locked out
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

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    sendTokenResponse(user, 200, res, 'Logged in successfully');
  } catch (error) {
    next(error);
  }
};

// @desc    Log out user & clear cookie (Addendum 5: clears cookie only)
// @route   POST /api/auth/logout
// @access  Public
const logout = async (req, res) => {
  const isProduction = process.env.NODE_ENV === 'production';
  const cookieSameSite = process.env.COOKIE_SAMESITE || (isProduction ? 'lax' : 'lax');
  const cookieSecure = process.env.COOKIE_SECURE === 'true' || isProduction;

  res.cookie('token', 'none', {
    expires: new Date(Date.now() + 1000),
    httpOnly: true,
    secure: cookieSecure,
    sameSite: cookieSameSite,
    path: '/',
  });

  res.status(200).json({
    success: true,
    message: 'User logged out successfully',
  });
};

// @desc    Log out of all devices (Addendum 5: increments tokenVersion)
// @route   POST /api/auth/logout-all
// @access  Private
const logoutAll = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (user) {
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      await user.save();
    }

    const isProduction = process.env.NODE_ENV === 'production';
    const cookieSameSite = process.env.COOKIE_SAMESITE || (isProduction ? 'lax' : 'lax');
    const cookieSecure = process.env.COOKIE_SECURE === 'true' || isProduction;

    res.cookie('token', 'none', {
      expires: new Date(Date.now() + 1000),
      httpOnly: true,
      secure: cookieSecure,
      sameSite: cookieSameSite,
      path: '/',
    });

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

    if (name) user.name = name.trim();
    if (currency) user.currency = currency.toUpperCase();
    if (timezone) user.timezone = timezone.trim();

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

    if (email && email.toLowerCase() !== user.email) {
      const normalizedEmail = email.toLowerCase().trim();
      const emailExists = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'This email is already in use by another account',
        });
      }
      user.email = normalizedEmail;
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        currency: user.currency,
        timezone: user.timezone || 'Asia/Kolkata',
        openingBalance: user.openingBalance || 0,
        dashboardPreferences: user.dashboardPreferences,
        reminders: user.reminders,
        createdAt: user.createdAt,
      },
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
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        currency: user.currency,
        timezone: user.timezone || 'Asia/Kolkata',
        openingBalance: user.openingBalance,
        dashboardPreferences: user.dashboardPreferences,
        reminders: user.reminders,
        createdAt: user.createdAt,
      },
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

    if (dashboardPreferences) {
      user.dashboardPreferences = {
        ...user.dashboardPreferences.toObject(),
        ...dashboardPreferences,
      };
    }

    if (reminders) {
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

// @desc    Change user password (Addendum 5: increments tokenVersion)
// @route   PUT /api/auth/change-password
// @access  Private
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmNewPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Please provide current and new password',
      });
    }

    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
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
    // Invalidate existing sessions across other devices
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    // Re-issue cookie for current session
    sendTokenResponse(user, 200, res, 'Password changed successfully');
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

    // Invalidate tokens immediately
    await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });

    // Cascade deletion of all financial records
    await Promise.all([
      Expense.deleteMany({ userId }),
      Income.deleteMany({ userId }),
      Savings.deleteMany({ userId }),
      SavingsGoal.deleteMany({ userId }),
      Budget.deleteMany({ userId }),
      Recurring.deleteMany({ userId }),
      Category.deleteMany({ userId }),
      User.deleteOne({ _id: userId }),
    ]);

    // Clear session cookie
    const isProduction = process.env.NODE_ENV === 'production';
    const cookieSameSite = process.env.COOKIE_SAMESITE || (isProduction ? 'lax' : 'lax');
    const cookieSecure = process.env.COOKIE_SECURE === 'true' || isProduction;

    res.cookie('token', 'none', {
      expires: new Date(Date.now() + 1000),
      httpOnly: true,
      secure: cookieSecure,
      sameSite: cookieSameSite,
      path: '/',
    });

    res.status(200).json({
      success: true,
      message: 'Your account and all associated financial records have been permanently erased.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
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
