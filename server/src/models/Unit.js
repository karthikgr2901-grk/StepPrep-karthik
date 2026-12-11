const mongoose = require('mongoose');

const unitSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 160,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

unitSchema.index({ user: 1, subject: 1, order: 1 });

module.exports = mongoose.model('Unit', unitSchema);
