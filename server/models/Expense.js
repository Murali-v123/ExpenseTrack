const mongoose = require('mongoose');

const EXPENSE_CATEGORIES = [
  'Food',
  'Groceries',
  'Transport',
  'Shopping',
  'Bills',
  'Education',
  'Entertainment',
  'Healthcare',
  'Subscriptions',
  'Other',
];

const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Debit Card',
  'Credit Card',
  'Bank Transfer',
  'Other',
];

const expenseSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [100, 'Title cannot exceed 100 characters'],
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      index: true,
    },
    date: {
      type: Date,
      required: [true, 'Date is required'],
      default: Date.now,
      index: true,
    },
    paymentMethod: {
      type: String,
      required: [true, 'Payment method is required'],
      trim: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
    // Soft-delete safety
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    // Link to recurring schedule if auto/manually generated
    recurringId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Recurring',
      default: null,
      index: true,
    },
    // Cycle day identifier (e.g. '2026-03-31') for idempotent recurring payments (Addendum 4)
    recurringCycleDay: {
      type: String,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

expenseSchema.index({ userId: 1, isDeleted: 1, date: -1 });
expenseSchema.index({ userId: 1, isDeleted: 1, category: 1 });
// Partial unique index on (userId, recurringId, recurringCycleDay) prevents duplicate recurring charges
// while allowing arbitrary ordinary expenses (where recurringId is null).
expenseSchema.index(
  { userId: 1, recurringId: 1, recurringCycleDay: 1 },
  {
    unique: true,
    partialFilterExpression: {
      recurringId: { $type: 'objectId' },
      recurringCycleDay: { $type: 'string' },
    },
  }
);

module.exports = {
  Expense: mongoose.model('Expense', expenseSchema),
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
};
