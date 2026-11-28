/**
 * src/controllers/claimController.js
 * ------------------------------------------------------------------
 * Claim management - the heart of the "track recovery requests" part
 * of the specification.
 *
 * Rules enforced here:
 *   - you cannot claim your own report (400)
 *   - you cannot claim the same item twice (400)
 *   - you cannot claim an item that is already Resolved (400)
 *   - only the item owner or an admin can see/decide its claims (403)
 *   - approving a claim marks the item "Claimed" and auto-rejects the
 *     competing pending claims so the queue stays clean
 * ------------------------------------------------------------------
 */

const Claim = require('../models/Claim');
const Item = require('../models/Item');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { stripTags, isObjectId } = require('../utils/sanitize');

const CLAIM_POPULATE = [
  { path: 'item', select: 'title category location type status imageUrl date' },
  { path: 'claimant', select: 'name email phone' },
  { path: 'reviewedBy', select: 'name role' },
];

/**
 * @route   POST /api/items/:id/claims
 * @access  Private
 * @body    { message, contact? }
 */
const createClaim = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw ApiError.badRequest('Invalid item id.');

  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('Item not found.');

  if (item.reportedBy.equals(req.user._id)) {
    throw ApiError.badRequest('You cannot submit a claim on your own report.');
  }
  if (item.status === 'Resolved') {
    throw ApiError.badRequest('This item is already resolved and cannot be claimed.');
  }

  const existing = await Claim.findOne({ item: item._id, claimant: req.user._id });
  if (existing) {
    throw ApiError.badRequest('You have already submitted a claim for this item.');
  }

  const claim = await Claim.create({
    item: item._id,
    claimant: req.user._id,
    message: stripTags(req.body.message),
    contact: stripTags(req.body.contact || ''),
  });

  await claim.populate(CLAIM_POPULATE);

  return res.status(201).json({
    success: true,
    message: 'Claim submitted. The item owner will review it.',
    data: claim,
  });
});

/**
 * @route   GET /api/items/:id/claims
 * @access  Private (item owner or admin)
 */
const getClaimsForItem = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw ApiError.badRequest('Invalid item id.');

  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('Item not found.');

  const isOwner = item.reportedBy.equals(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('Only the item owner or an admin can view these claims.');
  }

  const claims = await Claim.find({ item: item._id })
    .populate(CLAIM_POPULATE)
    .sort({ createdAt: -1 });

  return res.status(200).json({ success: true, count: claims.length, data: claims });
});

/**
 * @route   GET /api/claims/mine
 * @access  Private
 * Claims the logged-in user has submitted on other people's items.
 */
const getMyClaims = asyncHandler(async (req, res) => {
  const claims = await Claim.find({ claimant: req.user._id })
    .populate(CLAIM_POPULATE)
    .sort({ createdAt: -1 });

  return res.status(200).json({ success: true, count: claims.length, data: claims });
});

/**
 * @route   GET /api/claims/received
 * @access  Private
 * Claims other users submitted on items the logged-in user reported.
 */
const getReceivedClaims = asyncHandler(async (req, res) => {
  const myItems = await Item.find({ reportedBy: req.user._id }).select('_id');
  const itemIds = myItems.map((i) => i._id);

  const claims = await Claim.find({ item: { $in: itemIds } })
    .populate(CLAIM_POPULATE)
    .sort({ status: 1, createdAt: -1 });

  return res.status(200).json({ success: true, count: claims.length, data: claims });
});

/**
 * @route   GET /api/claims/:id
 * @access  Private (claimant, item owner or admin)
 */
const getClaimById = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw ApiError.badRequest('Invalid claim id.');

  const claim = await Claim.findById(req.params.id).populate(CLAIM_POPULATE);
  if (!claim) throw ApiError.notFound('Claim not found.');

  const isClaimant = claim.claimant._id.equals(req.user._id);
  const item = await Item.findById(claim.item._id).select('reportedBy');
  const isOwner = item && item.reportedBy.equals(req.user._id);

  if (!isClaimant && !isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('You are not allowed to view this claim.');
  }

  return res.status(200).json({ success: true, data: claim });
});

/**
 * @route   PATCH /api/claims/:id
 * @access  Private (item owner or admin)
 * @body    { status: "Approved" | "Rejected", reviewNote? }
 */
const updateClaimStatus = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw ApiError.badRequest('Invalid claim id.');

  const { status, reviewNote } = req.body;
  if (!['Approved', 'Rejected'].includes(status)) {
    throw ApiError.badRequest('Status must be either "Approved" or "Rejected".');
  }

  const claim = await Claim.findById(req.params.id);
  if (!claim) throw ApiError.notFound('Claim not found.');

  const item = await Item.findById(claim.item);
  if (!item) throw ApiError.notFound('The item for this claim no longer exists.');

  const isOwner = item.reportedBy.equals(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('Only the item owner or an admin can review this claim.');
  }

  if (claim.status !== 'Pending') {
    throw ApiError.badRequest(`This claim has already been ${claim.status.toLowerCase()}.`);
  }

  claim.status = status;
  claim.reviewedBy = req.user._id;
  claim.reviewedAt = new Date();
  claim.reviewNote = stripTags(reviewNote || '');
  await claim.save();

  if (status === 'Approved') {
    // The item is spoken for
    item.status = 'Claimed';
    await item.save();

    // Auto-reject the other pending claims on the same item
    await Claim.updateMany(
      { item: item._id, _id: { $ne: claim._id }, status: 'Pending' },
      {
        $set: {
          status: 'Rejected',
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          reviewNote: 'Another claim for this item was approved.',
        },
      }
    );
  }

  await claim.populate(CLAIM_POPULATE);

  return res.status(200).json({
    success: true,
    message: `Claim ${status.toLowerCase()}.`,
    data: claim,
  });
});

/**
 * @route   DELETE /api/claims/:id
 * @access  Private (claimant, only while Pending)
 * Lets a user withdraw a claim they submitted by mistake.
 */
const deleteClaim = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw ApiError.badRequest('Invalid claim id.');

  const claim = await Claim.findById(req.params.id);
  if (!claim) throw ApiError.notFound('Claim not found.');

  const isClaimant = claim.claimant.equals(req.user._id);
  if (!isClaimant && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only withdraw your own claim.');
  }
  if (claim.status !== 'Pending' && req.user.role !== 'admin') {
    throw ApiError.badRequest('Only pending claims can be withdrawn.');
  }

  await Claim.deleteOne({ _id: claim._id });
  return res.status(200).json({ success: true, message: 'Claim withdrawn.' });
});

module.exports = {
  createClaim,
  getClaimsForItem,
  getMyClaims,
  getReceivedClaims,
  getClaimById,
  updateClaimStatus,
  deleteClaim,
};
