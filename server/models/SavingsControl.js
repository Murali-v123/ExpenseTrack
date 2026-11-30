const mongoose = require('mongoose');

const savingsControlSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    // Total savings accumulated in paise (1 INR = 100 paise)
    totalPaise: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Total savings cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'totalPaise must be an integer',
      },
    },
    // Portions of total savings currently allocated to goals in paise
    allocatedPaise: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Allocated savings cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'allocatedPaise must be an integer',
      },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual for unallocated general savings in paise
savingsControlSchema.virtual('generalPaise').get(function () {
  return this.totalPaise - this.allocatedPaise;
});

// Pre-save validation for invariants
savingsControlSchema.pre('save', function (next) {
  if (this.totalPaise < this.allocatedPaise) {
    return next(new Error('Invariant violation: totalPaise cannot be less than allocatedPaise'));
  }
  next();
});

module.exports = {
  SavingsControl: mongoose.model('SavingsControl', savingsControlSchema),
};
