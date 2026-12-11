const mongoose = require('mongoose');

const COLOR_TAGS = ['teal', 'ochre', 'slate', 'moss', 'brick', 'umber'];

const subjectSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 20,
      default: '',
    },
    colorTag: {
      type: String,
      enum: COLOR_TAGS,
      default: 'teal',
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

subjectSchema.index({ user: 1, order: 1 });

module.exports = mongoose.model('Subject', subjectSchema);
module.exports.COLOR_TAGS = COLOR_TAGS;
