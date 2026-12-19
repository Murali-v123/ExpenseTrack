const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [50, 'Name cannot exceed 50 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
      index: true,
    },
    passwordHash: {
      type: String,
      required: [true, 'Password is required'],
    },
    currency: {
      type: String,
      default: 'INR',
      trim: true,
      uppercase: true,
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
      trim: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      required: true,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
      required: true,
    },
    lockUntil: {
      type: Date,
      default: null,
    },
    openingBalance: {
      type: Number,
      default: 0,
      min: [0, 'Opening balance cannot be negative'],
    },
    // Dashboard customization & privacy preferences
    dashboardPreferences: {
      visibleCards: {
        type: [String],
        default: ['availableBalance', 'monthlyIncome', 'monthlyExpenses', 'totalSavings'],
      },
      visibleSections: {
        insights: { type: Boolean, default: true },
        trends: { type: Boolean, default: true },
        categories: { type: Boolean, default: true },
        goals: { type: Boolean, default: true },
        recent: { type: Boolean, default: true },
      },
      privacyMode: {
        type: Boolean,
        default: false,
      },
    },
    // Reminders: server is single source of truth
    reminders: {
      dailyExpense: {
        enabled: { type: Boolean, default: false },
        time: { type: String, default: '21:00' },
      },
      weeklyReview: {
        enabled: { type: Boolean, default: false },
        dayOfWeek: { type: Number, default: 0 }, // 0 = Sunday
        time: { type: String, default: '18:00' },
      },
      monthlyBudget: {
        enabled: { type: Boolean, default: false },
        dayOfMonth: { type: Number, default: 1 },
        time: { type: String, default: '09:00' },
      },
      recurringPayments: {
        enabled: { type: Boolean, default: true },
      },
    },
  },
  {
    timestamps: true,
  }
);

// Encrypt password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('passwordHash')) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
  next();
});

// Compare password
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.passwordHash);
};

// Safe JSON serialization (never expose passwordHash or internal tokenVersion)
userSchema.methods.toJSON = function () {
  const user = this.toObject();
  delete user.passwordHash;
  return user;
};

module.exports = mongoose.model('User', userSchema);
