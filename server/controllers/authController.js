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
const sendTokenResponse = (user, statusCode, res, message = 'Success') => {
  const token = jwt.sign(
    { id: user._id },
    process.env.JWT_SECRET || 'dev_jwt_secret_expensetrack_secure_key_12345',
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '30d',
    }
  );

  const cookieOptions = {
    expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  };

  res.status(statusCode).cookie('token', token, cookieOptions).json({
    success: true,
    message,
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      currency: user.currency || 'INR',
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
    const { name, email, password, confirmPassword, currency, openingBalance } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email and password',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters',
      });
    }

    if (confirmPassword && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match',
      });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });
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
      email: email.toLowerCase().trim(),
      passwordHash: password,
      currency: currency || 'INR',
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
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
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

// @desc    Log out user & clear cookie
// @route   POST /api/auth/logout
// @access  Public
const logout = async (req, res) => {
  res.cookie('token', 'none', {
    expires: new Date(Date.now() + 5 * 1000),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  });

  res.status(200).json({
    success: true,
    message: 'User logged out successfully',
  });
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

// @desc    Update user profile (name, currency, opening balance)
// @route   PUT /api/auth/profile
// @access  Private
const updateProfile = async (req, res, next) => {
  try {
    const { name, email, currency, openingBalance } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (name) user.name = name.trim();
    if (currency) user.currency = currency.toUpperCase();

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
      const emailExists = await User.findOne({ email: email.toLowerCase() });
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'This email is already in use by another account',
        });
      }
      user.email = email.toLowerCase().trim();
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

// @desc    Change user password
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

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters',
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
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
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
    res.cookie('token', 'none', {
      expires: new Date(Date.now() + 5 * 1000),
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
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
  getMe,
  updateProfile,
  updateOpeningBalance,
  updatePreferences,
  changePassword,
  deleteAccount,
};
