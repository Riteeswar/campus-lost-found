/**
 * src/routes/adminRoutes.js
 * ------------------------------------------------------------------
 * Every route here is behind protect + adminOnly, so a normal user
 * always receives 403 Forbidden.
 * ------------------------------------------------------------------
 */

const express = require('express');
const { body, param } = require('express-validator');

const {
  getStats,
  getAllItems,
  updateItemStatus,
  getAllClaims,
  getAllUsers,
  adminDeleteItem,
  getAdminMeta,
} = require('../controllers/adminController');
const validate = require('../middleware/validate');
const { protect, adminOnly } = require('../middleware/auth');
const { STATUSES } = require('../models/Item');

const router = express.Router();

router.use(protect, adminOnly);

router.get('/stats', getStats);
router.get('/meta', getAdminMeta);
router.get('/items', getAllItems);
router.get('/claims', getAllClaims);
router.get('/users', getAllUsers);

router.patch(
  '/items/:id/status',
  [param('id').isMongoId().withMessage('Invalid item id')],
  [body('status').isIn(STATUSES).withMessage(`Status must be one of: ${STATUSES.join(', ')}`)],
  validate,
  updateItemStatus
);

router.delete(
  '/items/:id',
  [param('id').isMongoId().withMessage('Invalid item id')],
  validate,
  adminDeleteItem
);

module.exports = router;
