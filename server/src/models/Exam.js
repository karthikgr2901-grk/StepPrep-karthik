const mongoose = require('mongoose');

const checklistItemSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    done: {
      type: Boolean,
      default: false,
    },
  },
  { _id: true }
);

const examSchema = new mongoose.Schema(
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
      maxlength: 140,
    },
    type: {
      type: String,
      enum: ['unit test', 'midterm', 'final', 'entrance'],
      default: 'midterm',
    },
    date: {
      type: Date,
      required: true,
    },
    startTime: {
      type: String,
      default: '09:00',
    },
    durationMin: {
      type: Number,
      default: 180,
      min: 15,
      max: 600,
    },
    maxMarks: {
      type: Number,
      default: 100,
      min: 1,
      max: 1000,
    },
    targetMarks: {
      type: Number,
      default: 80,
      min: 0,
      max: 1000,
    },
    revisionDays: {
      type: Number,
      default: null,
      min: 1,
      max: 30,
    },
    checklist: {
      type: [checklistItemSchema],
      default: () => [
        { text: 'Hall ticket or student ID printed', done: false },
        { text: 'Stationery, pens, and permitted calculator packed', done: false },
        { text: 'Exam hall location and travel route checked', done: false },
      ],
    },
  },
  { timestamps: true }
);

examSchema.index({ user: 1, date: 1 });
examSchema.index({ user: 1, subject: 1 });

module.exports = mongoose.model('Exam', examSchema);
