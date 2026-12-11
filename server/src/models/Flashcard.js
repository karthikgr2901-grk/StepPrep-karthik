const mongoose = require('mongoose');

const flashcardSchema = new mongoose.Schema(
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
      default: null, // null after a syllabus reset that kept the card
    },
    front: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1000,
    },
    back: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2000,
    },
    easeFactor: {
      type: Number,
      default: 2.5,
      min: 1.3,
      max: 4.0,
    },
    intervalDays: {
      type: Number,
      default: 1,
      min: 0,
    },
    repetitions: {
      type: Number,
      default: 0,
      min: 0,
    },
    dueDate: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

flashcardSchema.index({ user: 1, dueDate: 1 });

module.exports = mongoose.model('Flashcard', flashcardSchema);
