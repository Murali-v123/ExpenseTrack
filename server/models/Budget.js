const mongoose = require('mongoose');

const budgetSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    year: {
      type: Number,
      required: true,
      min: 2000,
      max: 2100,
    },
    amount: {
      type: Number,
      required: [true, 'Budget amount is required'],
      min: [0, 'Budget cannot be negative'],
    },
  },
  {
    timestamps: true,
  }
);

// One budget per user per month and year
budgetSchema.index({ userId: 1, month: 1, year: 1 }, { unique: true });

module.exports = {
  Budget: mongoose.model('Budget', budgetSchema),
};
