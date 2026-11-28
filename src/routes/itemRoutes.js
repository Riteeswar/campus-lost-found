/**
 * src/routes/itemRoutes.js
 * ------------------------------------------------------------------
 * IMPORTANT: fixed paths (/mine, /meta, /duplicates, /stats/summary)
 * are declared BEFORE the "/:id" route, otherwise Express would treat
 * "mine" as an id.
 * ------------------------------------------------------------------
 */

const express = require('express');
const { body, param } = require('express-validator');

const {
  listItems,
  getItemMeta,
  getPublicStats,
  checkDuplicates,
  getMyItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
} = require('../controllers/itemController');
const {
  createClaim,
  getClaimsForItem,
} = require('../controllers/claimController');

const validate = require('../middleware/validate');
const { protect, optionalAuth } = require('../middleware/auth');
const { singleImage } = require('../middleware/upload');
const { CATEGORIES, LISTING_TYPES, STATUSES } = require('../models/Item');

const router = express.Router();

/* ------------------------------------------------------------------ */
/* Validation chains                                                   */
/* ------------------------------------------------------------------ */

const itemRules = (isUpdate = false) => {
  // On PATCH/PUT every field is optional; on POST all are required.
  const field = (name) => (isUpdate ? body(name).optional() : body(name));

  return [
    field('title')
      .trim()
      .isLength({ min: 3, max: 120 })
      .withMessage('Item name must be 3-120 characters'),
    field('description')
      .trim()
      .isLength({ min: 10, max: 1000 })
      .withMessage('Description must be 10-1000 characters'),
    field('category')
      .isIn(CATEGORIES)
      .withMessage(`Category must be one of: ${CATEGORIES.join(', ')}`),
    field('location')
      .trim()
      .isLength({ min: 2, max: 80 })
      .withMessage('Location must be 2-80 characters'),
    field('type')
      .isIn(LISTING_TYPES)
      .withMessage('Type must be either "Lost" or "Found"'),
    field('date')
      .isISO8601()
      .withMessage('Date must be a valid date (YYYY-MM-DD)')
      .custom((value) => {
        // An item cannot be lost or found in the future
        const d = new Date(value);
        const endOfToday = new Date();
        endOfToday.setHours(23, 59, 59, 999);
        if (d > endOfToday) throw new Error('Date cannot be in the future');
        return true;
      }),
    body('status')
      .optional()
      .isIn(STATUSES)
      .withMessage(`Status must be one of: ${STATUSES.join(', ')}`),
    body('imageUrl')
      .optional({ nullable: true })
      .custom((value) => {
        if (value === '' || value === null) return true;
        if (!/^https?:\/\/.+/i.test(value)) {
          throw new Error('imageUrl must be an http(s) URL, or upload a file instead');
        }
        return true;
      }),
  ];
};

const idParam = [param('id').isMongoId().withMessage('Invalid item id')];

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

// Public
router.get('/', listItems);
router.get('/meta', getItemMeta);
router.get('/stats/summary', getPublicStats);
router.get('/duplicates', checkDuplicates);

// Private - the current user's own reports
router.get('/mine', protect, getMyItems);

// Public single item (claims are attached only for owner/admin)
router.get('/:id', optionalAuth, idParam, validate, getItemById);

// Private CRUD
router.post('/', protect, singleImage('image'), itemRules(false), validate, createItem);
router.put('/:id', protect, singleImage('image'), idParam, itemRules(true), validate, updateItem);
router.patch('/:id', protect, singleImage('image'), idParam, itemRules(true), validate, updateItem);
router.delete('/:id', protect, idParam, validate, deleteItem);

// Nested claims
router.post('/:id/claims', protect, idParam, validate, createClaim);
router.get('/:id/claims', protect, idParam, validate, getClaimsForItem);

module.exports = router;
