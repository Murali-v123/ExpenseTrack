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
    // Total savings accumulated in integer paise (1 INR = 100 paise)
    totalPaise: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'totalPaise must be an integer',
      },
    },
    // Portion of total savings currently allocated to goals in integer paise
    allocatedPaise: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'allocatedPaise must be an integer',
      },
    },
    // Flagged true only if legacy or external corruption created an invariant violation
    // (never silently clamped to zero)
    inconsistent: {
      type: Boolean,
      default: false,
    },
    inconsistentReason: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

savingsControlSchema.virtual('generalPaise').get(function () {
  return this.totalPaise - this.allocatedPaise;
});

savingsControlSchema.pre('save', function (next) {
  const violated =
    this.totalPaise < 0 ||
    this.allocatedPaise < 0 ||
    this.totalPaise < this.allocatedPaise;

  // Normal state must strictly satisfy all invariants; only pre-flagged inconsistent
  // diagnostic documents may preserve corrupted values for auditability.
  if (violated && !this.inconsistent) {
    return next(
      new Error(
        `Invariant violation on SavingsControl (totalPaise=${this.totalPaise}, allocatedPaise=${this.allocatedPaise})`
      )
    );
  }
  next();
});

module.exports = {
  SavingsControl: mongoose.model('SavingsControl', savingsControlSchema),
};
