/**
 * Migration 001: drop the retired "venue" field from existing exams.
 * Safe to run more than once, and safe to skip: the Exam schema no longer declares the field, so old documents that
 * still carry it keep working (Mongoose ignores unknown stored fields and it is never returned by the API).
 *
 *   node scripts/migrations/001-drop-exam-venue.js
 * Uses MONGODB_URI from the server's .env.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });
const mongoose = require('mongoose');

(async () => {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) {
    console.error('Set MONGODB_URI first.');
    process.exit(1);
  }
  await mongoose.connect(uri);
  const res = await mongoose.connection.collection('exams').updateMany({ venue: { $exists: true } }, { $unset: { venue: '' } });
  console.log(`Exams updated: ${res.modifiedCount}`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
