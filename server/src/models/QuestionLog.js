const mongoose = require('mongoose');

const questionLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    topic: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Topic',
      required: true,
    },
    source: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 160,
    },
    attempted: {
      type: Number,
      required: true,
      min: 1,
    },
    correct: {
      type: Number,
      required: true,
      min: 0,
    },
    date: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

questionLogSchema.index({ user: 1, topic: 1 });

module.exports = mongoose.model('QuestionLog', questionLogSchema);
