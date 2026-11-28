/**
 * src/routes/claimRoutes.js
 * ------------------------------------------------------------------
 * GET   /api/claims/mine      claims I submitted
 * GET   /api/claims/received  claims on my items
 * GET   /api/claims/:id
 * PATCH /api/claims/:id       approve / reject (owner or admin)
 * DELETE /api/claims/:id      withdraw my pending claim
 * ------------------------------------------------------------------
 */

const express = require('express');
const { body, param } = require('express-validator');

const {
  getMyClaims,
  getReceivedClaims,
  getClaimById,
  updateClaimStatus,
  deleteClaim,
} = require('../controllers/claimController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');

const router = express.Router();

const idParam = [param('id').isMongoId().withMessage('Invalid claim id')];

router.use(protect); // every claim route requires a logged-in user

router.get('/mine', getMyClaims);
router.get('/received', getReceivedClaims);

router.get('/:id', idParam, validate, getClaimById);

router.patch(
  '/:id',
  idParam,
  [
    body('status')
      .isIn(['Approved', 'Rejected'])
      .withMessage('Status must be "Approved" or "Rejected"'),
    body('reviewNote').optional().trim().isLength({ max: 300 }).withMessage('Note too long'),
  ],
  validate,
  updateClaimStatus
);

router.delete('/:id', idParam, validate, deleteClaim);

module.exports = router;
