const mongoose = require('mongoose');

const topicSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
    },
    unit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    estimatedHours: {
      type: Number,
      default: 2,
      min: 0.25,
      max: 100,
    },
    difficulty: {
      type: Number,
      default: 3,
      min: 1,
      max: 5,
    },
    weightage: {
      type: Number,
      default: 10,
      min: 0,
      max: 1000,
    },
    importance: {
      type: String,
      enum: ['must-know', 'should-know', 'nice-to-know'],
      default: 'should-know',
    },
    status: {
      type: String,
      enum: ['not_started', 'in_progress', 'studied', 'revised'],
      default: 'not_started',
    },
    confidence: {
      type: Number,
      default: 3,
      min: 1,
      max: 5,
    },
    prerequisites: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Topic',
      },
    ],
    order: {
      type: Number,
      default: 0,
    },
    lastStudiedAt: {
      type: Date,
      default: null,
    },
    lastRevisedAt: {
      type: Date,
      default: null,
    },
    revisionCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

topicSchema.index({ user: 1, subject: 1 });
topicSchema.index({ user: 1, unit: 1, order: 1 });

module.exports = mongoose.model('Topic', topicSchema);
