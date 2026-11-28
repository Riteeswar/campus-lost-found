/**
 * src/models/User.js
 * ------------------------------------------------------------------
 * A portal user. Two roles:
 *   - "user"  : a student who reports items and submits claims
 *   - "admin" : can manage every listing and every claim
 *
 * The password is hashed with bcryptjs in a pre-save hook and is
 * excluded from queries by default (select: false), so it can never
 * leak through a populated response by accident.
 * ------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const SALT_ROUNDS = 10;

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [60, 'Name cannot exceed 60 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false, // never returned unless explicitly asked for
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    // Optional contact detail shown to the other party once a claim is approved
    phone: {
      type: String,
      trim: true,
      maxlength: [15, 'Phone number cannot exceed 15 characters'],
      default: '',
    },
  },
  { timestamps: true }
);

/**
 * Hash the password whenever it is new or changed.
 * `this.isModified` keeps re-saves from re-hashing an already hashed value.
 */
userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(SALT_ROUNDS);
    this.password = await bcrypt.hash(this.password, salt);
    return next();
  } catch (err) {
    return next(err);
  }
});

/** Compare a plain-text password with the stored hash. */
userSchema.methods.comparePassword = function comparePassword(plain) {
  return bcrypt.compare(plain, this.password);
};

/** Safe representation for API responses - no password, no internals. */
userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    phone: this.phone,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
