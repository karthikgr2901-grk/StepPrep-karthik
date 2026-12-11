const mongoose = require('mongoose');

const topicBreakdownSchema = new mongoose.Schema(
  {
    topic: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Topic',
      required: true,
    },
    correct: { type: Number, default: 0, min: 0 },
    incorrect: { type: Number, default: 0, min: 0 },
    marks: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const testAttemptSchema = new mongoose.Schema(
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
      default: null, // null after a reset that kept the test history
    },
    exam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Exam',
      default: null,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 140,
      default: '',
    },
    kind: {
      type: String,
      enum: ['mock', 'class', 'final'],
      default: 'mock',
    },
    date: {
      type: Date,
      required: true,
    },
    marksObtained: {
      type: Number,
      required: true,
      min: 0,
    },
    totalMarks: {
      type: Number,
      required: true,
      min: 1,
    },
    durationMin: {
      type: Number,
      default: 60,
      min: 5,
      max: 600,
    },
    topicBreakdown: {
      type: [topicBreakdownSchema],
      default: [],
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
  },
  { timestamps: true }
);

testAttemptSchema.index({ user: 1, subject: 1, date: 1 });

module.exports = mongoose.model('TestAttempt', testAttemptSchema);
