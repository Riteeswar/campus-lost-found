/**
 * src/models/Claim.js
 * ------------------------------------------------------------------
 * A claim is one user saying "this item is mine" (or "I picked this up,
 * here is how the owner can reach me").
 *
 * Workflow:
 *   user submits claim          -> status Pending
 *   item owner / admin approves -> status Approved, item becomes Claimed
 *   item owner / admin rejects  -> status Rejected, item stays Open
 * ------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const CLAIM_STATUSES = ['Pending', 'Approved', 'Rejected'];

const claimSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
      index: true,
    },
    claimant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    /** Proof / ownership description written by the claimant. */
    message: {
      type: String,
      required: [true, 'Please describe why this item is yours'],
      trim: true,
      minlength: [10, 'Please give at least 10 characters of proof or description'],
      maxlength: [1000, 'Claim message cannot exceed 1000 characters'],
    },
    /** Optional contact info the claimant shares with the item owner. */
    contact: {
      type: String,
      trim: true,
      maxlength: [120, 'Contact info cannot exceed 120 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: { values: CLAIM_STATUSES, message: 'Invalid claim status' },
      default: 'Pending',
      index: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    /** Optional note the reviewer leaves when approving/rejecting. */
    reviewNote: {
      type: String,
      trim: true,
      maxlength: [300, 'Review note cannot exceed 300 characters'],
      default: '',
    },
  },
  { timestamps: true }
);

// One user can claim a given item only once.
claimSchema.index({ item: 1, claimant: 1 }, { unique: true });

module.exports = mongoose.model('Claim', claimSchema);
module.exports.CLAIM_STATUSES = CLAIM_STATUSES;
