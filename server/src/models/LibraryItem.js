const mongoose = require('mongoose');

const LIBRARY_TYPES = ['Notes', 'Question Bank', 'Reference', 'Previous Year Paper', 'Timetable', 'Other'];

const libraryItemSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['file', 'link'], required: true },
    type: { type: String, enum: LIBRARY_TYPES, default: 'Other' },
    category: {
      type: String,
      enum: ['document', 'pdf', 'image', 'link', 'other'],
      default: 'other',
    },
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 180 },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    tags: { type: [String], default: [] },
    pinned: { type: Boolean, default: false },
    // file items
    originalName: { type: String, default: '' },
    storedName: { type: String, default: '' },
    mime: { type: String, default: '' },
    ext: { type: String, default: '' },
    size: { type: Number, default: 0 },
    // link items
    url: { type: String, default: '' },
    // uploaded but not yet confirmed (timetable read before import)
    pending: { type: Boolean, default: false },
  },
  { timestamps: true }
);

libraryItemSchema.index({ user: 1, pinned: -1, createdAt: -1 });

module.exports = mongoose.model('LibraryItem', libraryItemSchema);
module.exports.LIBRARY_TYPES = LIBRARY_TYPES;
