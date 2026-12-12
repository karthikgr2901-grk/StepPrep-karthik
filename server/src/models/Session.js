const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    plan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Plan',
      required: true,
    },
    exam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Exam',
      default: null,
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
    },
    topic: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Topic',
      required: true,
    },
    type: {
      type: String,
      enum: ['learn', 'revise', 'final-revise', 'test'],
      default: 'learn',
    },
    date: {
      type: Date,
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
    },
    startTime: {
      type: String,
      default: '17:00',
    },
    durationMin: {
      type: Number,
      required: true,
      min: 5,
      max: 480,
    },
    status: {
      type: String,
      enum: ['planned', 'done', 'missed', 'skipped'],
      default: 'planned',
    },
    locked: {
      type: Boolean,
      default: false,
    },
    actualMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    notes: {
      type: String,
      default: '',
      maxlength: 2000,
    },
  },
  { timestamps: true }
);

sessionSchema.index({ user: 1, date: 1 });
sessionSchema.index({ user: 1, plan: 1, dateKey: 1 });
sessionSchema.index({ user: 1, status: 1, date: 1 });

module.exports = mongoose.model('Session', sessionSchema);
