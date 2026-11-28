const mongoose = require('mongoose');

const recurringSchema = new mongoose.Schema(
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
    },
    paymentMethod: {
      type: String,
      default: 'UPI',
      trim: true,
    },
    frequency: {
      type: String,
      required: [true, 'Frequency is required'],
      enum: ['daily', 'weekly', 'monthly', 'yearly'],
      default: 'monthly',
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    anchorDay: {
      type: Number,
      min: 1,
      max: 31,
      default: function () {
        return this.startDate ? new Date(this.startDate).getDate() : 1;
      },
    },
    nextDueDate: {
      type: Date,
      required: true,
      index: true,
    },
    lastProcessedDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'paused'],
      default: 'active',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
    isAutoPaid: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

recurringSchema.index({ userId: 1, status: 1, nextDueDate: 1 });

module.exports = {
  Recurring: mongoose.model('Recurring', recurringSchema),
};
