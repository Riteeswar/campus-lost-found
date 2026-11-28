/**
 * src/models/Item.js
 * ------------------------------------------------------------------
 * A single lost or found report.
 *
 * status lifecycle:
 *   Open      -> freshly reported, nobody has claimed it yet
 *   Claimed   -> a claim was approved, owner is arranging the handover
 *   Resolved  -> item is back with its owner (owner or admin closes it)
 * ------------------------------------------------------------------
 */

const mongoose = require('mongoose');

/** The categories used by the report form and the filter dropdowns. */
const CATEGORIES = [
  'Electronics',
  'IDs & Cards',
  'Books & Notes',
  'Bags & Accessories',
  'Keys',
  'Other',
];

const LISTING_TYPES = ['Lost', 'Found'];
const STATUSES = ['Open', 'Claimed', 'Resolved'];

const itemSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Item name is required'],
      trim: true,
      minlength: [3, 'Item name must be at least 3 characters'],
      maxlength: [120, 'Item name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: { values: CATEGORIES, message: 'Invalid category' },
      index: true,
    },
    location: {
      type: String,
      required: [true, 'Campus location is required'],
      trim: true,
      maxlength: [80, 'Location cannot exceed 80 characters'],
      index: true,
    },
    date: {
      type: Date,
      required: [true, 'Date of loss/found is required'],
    },
    type: {
      type: String,
      required: [true, 'Listing type is required'],
      enum: { values: LISTING_TYPES, message: 'Type must be either Lost or Found' },
      index: true,
    },
    imageUrl: {
      type: String,
      default: null, // "/uploads/1690000000-photo.jpg" or an external https URL
    },
    status: {
      type: String,
      enum: { values: STATUSES, message: 'Invalid status' },
      default: 'Open',
      index: true,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true, // adds createdAt / updatedAt
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Compound index that matches the most common filter combination
// (type + category + newest first) so the home page stays fast.
itemSchema.index({ type: 1, category: 1, createdAt: -1 });

module.exports = mongoose.model('Item', itemSchema);
module.exports.CATEGORIES = CATEGORIES;
module.exports.LISTING_TYPES = LISTING_TYPES;
module.exports.STATUSES = STATUSES;
