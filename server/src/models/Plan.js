const mongoose = require('mongoose');

const atRiskItemSchema = new mongoose.Schema(
  {
    topicId: { type: String, required: true },
    topicTitle: { type: String, required: true },
    subjectId: { type: String, required: true },
    subjectName: { type: String, default: '' },
    priority: { type: Number, default: 0 },
    hoursShort: { type: Number, required: true },
    importance: { type: String, default: 'should-know' },
    reason: { type: String, required: true },
  },
  { _id: false }
);

const planSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    version: {
      type: Number,
      required: true,
      default: 1,
    },
    generatedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    paramsSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    atRiskReport: {
      type: [atRiskItemSchema],
      default: [],
    },
    workloadWarnings: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

planSchema.index({ user: 1, isActive: 1 });

module.exports = mongoose.model('Plan', planSchema);
