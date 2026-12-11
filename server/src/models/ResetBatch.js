const mongoose = require('mongoose');

/**
 * Soft-delete snapshot for "Reset and start fresh". Everything a reset removed or changed is parked here so it can be
 * undone for a short while, then a purge job drops the batch for good.
 */
const resetBatchSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    scope: { type: String, required: true },
    status: { type: String, enum: ['pending', 'applied', 'undone', 'failed'], default: 'pending' },
    counts: { type: mongoose.Schema.Types.Mixed, default: {} },
    snapshot: { type: mongoose.Schema.Types.Mixed, default: {} }, // { deleted: {Model: [docs]}, modified: {Model: [original docs]} }
    purgeAt: { type: Date, required: true },
  },
  { timestamps: true, minimize: false }
);

resetBatchSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('ResetBatch', resetBatchSchema);
