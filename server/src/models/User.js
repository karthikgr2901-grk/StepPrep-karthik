const mongoose = require('mongoose');

const availabilitySchema = new mongoose.Schema(
  {
    mon: { type: Number, default: 3, min: 0, max: 16 },
    tue: { type: Number, default: 3, min: 0, max: 16 },
    wed: { type: Number, default: 3, min: 0, max: 16 },
    thu: { type: Number, default: 3, min: 0, max: 16 },
    fri: { type: Number, default: 3, min: 0, max: 16 },
    sat: { type: Number, default: 4, min: 0, max: 16 },
    sun: { type: Number, default: 2, min: 0, max: 16 },
  },
  { _id: false }
);

const notificationPrefsSchema = new mongoose.Schema(
  {
    dailySessions: { type: Boolean, default: true },
    missedSessions: { type: Boolean, default: true },
    examReminders: { type: Boolean, default: true },
    emailReminders: { type: Boolean, default: false },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    gradeOrCourse: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    goal: {
      type: String,
      trim: true,
      maxlength: 240,
      default: '',
    },
    availability: {
      type: availabilitySchema,
      default: () => ({}),
    },
    blackoutDates: {
      type: [String],
      default: [],
    },
    sessionLength: {
      type: Number,
      default: 50,
      min: 15,
      max: 180,
    },
    breakLength: {
      type: Number,
      default: 10,
      min: 5,
      max: 60,
    },
    preferredTime: {
      type: String,
      enum: ['morning', 'afternoon', 'evening', 'night'],
      default: 'evening',
    },
    theme: {
      type: String,
      enum: ['light', 'dark'],
      default: 'light',
    },
    density: {
      type: String,
      enum: ['comfortable', 'compact'],
      default: 'comfortable',
    },
    notificationPrefs: {
      type: notificationPrefsSchema,
      default: () => ({}),
    },
    aiApps: {
      type: [{ _id: false, id: String, name: String, url: String, builtIn: Boolean }],
      default: undefined,
    },
    slogansEnabled: {
      type: Boolean,
      default: true,
    },
    onboardingCompleted: {
      type: Boolean,
      default: false,
    },
    refreshTokenHash: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    _id: this._id.toString(),
    name: this.name,
    email: this.email,
    gradeOrCourse: this.gradeOrCourse,
    goal: this.goal,
    availability: this.availability,
    blackoutDates: this.blackoutDates,
    sessionLength: this.sessionLength,
    breakLength: this.breakLength,
    preferredTime: this.preferredTime,
    theme: this.theme,
    density: this.density,
    notificationPrefs: this.notificationPrefs,
    aiApps: this.aiApps && this.aiApps.length ? this.aiApps : null,
    slogansEnabled: this.slogansEnabled !== false,
    onboardingCompleted: this.onboardingCompleted,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('User', userSchema);
