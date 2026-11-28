const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      maxlength: [50, 'Category name cannot exceed 50 characters'],
    },
    nameLower: {
      type: String,
      trim: true,
      lowercase: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: ['expense', 'income'],
      default: 'expense',
    },
    icon: {
      type: String,
      default: 'tag',
      trim: true,
    },
    color: {
      type: String,
      default: '#10b981',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Populate lowercase name before save
categorySchema.pre('save', function (next) {
  if (this.name) {
    this.nameLower = this.name.toLowerCase().trim();
  }
  next();
});

categorySchema.index({ userId: 1, type: 1, nameLower: 1 }, { unique: true });

module.exports = {
  Category: mongoose.model('Category', categorySchema),
};
