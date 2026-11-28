const mongoose = require('mongoose');

const GOAL_CATEGORIES = [
  'Emergency Fund',
  'Gadgets & Tech',
  'Travel & Vacation',
  'Vehicle',
  'Home & Living',
  'Education',
  'Investment',
  'Other',
];

const savingsGoalSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Goal name is required'],
      trim: true,
      maxlength: [100, 'Goal name cannot exceed 100 characters'],
    },
    targetAmount: {
      type: Number,
      required: [true, 'Target amount is required'],
      min: [1, 'Target amount must be at least 1'],
    },
    currentAmount: {
      type: Number,
      default: 0,
      min: [0, 'Current amount cannot be negative'],
    },
    targetDate: {
      type: Date,
      default: null,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    category: {
      type: String,
      enum: GOAL_CATEGORIES,
      default: 'Other',
    },
    icon: {
      type: String,
      default: 'piggy-bank',
      trim: true,
    },
    status: {
      type: String,
      enum: ['active', 'completed'],
      default: 'active',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

savingsGoalSchema.index({ userId: 1, status: 1 });

module.exports = {
  SavingsGoal: mongoose.model('SavingsGoal', savingsGoalSchema),
  GOAL_CATEGORIES,
};
