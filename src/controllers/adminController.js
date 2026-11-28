/**
 * src/controllers/adminController.js
 * ------------------------------------------------------------------
 * Admin-only endpoints: dashboard statistics, every listing, every
 * claim, and moderation actions. Access is guaranteed by the
 * protect + adminOnly middleware chain on the router.
 * ------------------------------------------------------------------
 */

const Item = require('../models/Item');
const Claim = require('../models/Claim');
const User = require('../models/User');
const { CATEGORIES, STATUSES } = require('../models/Item');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { isObjectId, stripTags } = require('../utils/sanitize');
const { removeUploadedFile } = require('../middleware/upload');
const { buildItemFilter, buildSort } = require('./itemController');

/**
 * @route   GET /api/admin/stats
 * @access  Private/Admin
 * The numbers shown on the admin dashboard cards.
 */
const getStats = asyncHandler(async (req, res) => {
  const [
    totalItems,
    lost,
    found,
    open,
    claimed,
    resolved,
    totalClaims,
    pendingClaims,
    approvedClaims,
    rejectedClaims,
    totalUsers,
    byCategory,
    recentClaims,
  ] = await Promise.all([
    Item.countDocuments(),
    Item.countDocuments({ type: 'Lost' }),
    Item.countDocuments({ type: 'Found' }),
    Item.countDocuments({ status: 'Open' }),
    Item.countDocuments({ status: 'Claimed' }),
    Item.countDocuments({ status: 'Resolved' }),
    Claim.countDocuments(),
    Claim.countDocuments({ status: 'Pending' }),
    Claim.countDocuments({ status: 'Approved' }),
    Claim.countDocuments({ status: 'Rejected' }),
    User.countDocuments({ role: 'user' }),
    Item.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Claim.find({ status: 'Pending' })
      .populate('claimant', 'name')
      .populate('item', 'title')
      .sort({ createdAt: -1 })
      .limit(5),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      items: { total: totalItems, lost, found, open, claimed, resolved },
      claims: { total: totalClaims, pending: pendingClaims, approved: approvedClaims, rejected: rejectedClaims },
      users: { students: totalUsers },
      byCategory,
      recentPendingClaims: recentClaims,
    },
  });
});

/**
 * @route   GET /api/admin/items
 * @access  Private/Admin
 * Same filters as the public list, but includes every status by default.
 */
const getAllItems = asyncHandler(async (req, res) => {
  const filter = buildItemFilter(req.query, { includeOwner: true });
  if (!req.query.status) filter.status = { $in: STATUSES };

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const [items, total] = await Promise.all([
    Item.find(filter)
      .populate('reportedBy', 'name email role')
      .sort(buildSort(req.query.sort))
      .skip((page - 1) * limit)
      .limit(limit),
    Item.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    count: items.length,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    data: items,
  });
});

/**
 * @route   PATCH /api/admin/items/:id/status
 * @access  Private/Admin
 * @body    { status: "Open" | "Claimed" | "Resolved" }
 */
const updateItemStatus = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw ApiError.badRequest('Invalid item id.');

  const { status } = req.body;
  if (!STATUSES.includes(status)) {
    throw ApiError.badRequest(`Status must be one of: ${STATUSES.join(', ')}`);
  }

  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('Item not found.');

  item.status = status;
  await item.save();
  await item.populate('reportedBy', 'name email role');

  return res.status(200).json({
    success: true,
    message: `Item marked as ${status}.`,
    data: item,
  });
});

/**
 * @route   GET /api/admin/claims
 * @access  Private/Admin
 * @query   status=Pending|Approved|Rejected
 */
const getAllClaims = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status && req.query.status !== 'all') {
    filter.status = req.query.status;
  }
  if (req.query.q) {
    // handled by the client side search in this simple version
  }

  const claims = await Claim.find(filter)
    .populate('item', 'title type status category location')
    .populate('claimant', 'name email')
    .populate('reviewedBy', 'name')
    .sort({ status: 1, createdAt: -1 })
    .limit(200);

  return res.status(200).json({ success: true, count: claims.length, data: claims });
});

/**
 * @route   GET /api/admin/users
 * @access  Private/Admin
 * Read-only user list - useful during a demo and for the report screenshots.
 */
const getAllUsers = asyncHandler(async (req, res) => {
  const users = await User.find().sort({ createdAt: -1 }).limit(200);
  return res.status(200).json({
    success: true,
    count: users.length,
    data: users.map((u) => u.toPublicJSON()),
  });
});

/**
 * @route   DELETE /api/admin/items/:id
 * @access  Private/Admin
 * Admin override for removing an inappropriate or duplicate listing.
 */
const adminDeleteItem = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw ApiError.badRequest('Invalid item id.');

  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('Item not found.');

  await Promise.all([Claim.deleteMany({ item: item._id }), Item.deleteOne({ _id: item._id })]);
  removeUploadedFile(item.imageUrl);

  return res.status(200).json({ success: true, message: 'Item removed by admin.' });
});

/**
 * @route   GET /api/admin/meta
 * @access  Private/Admin
 * Static lists so the admin UI does not hard-code categories.
 */
const getAdminMeta = asyncHandler(async (req, res) => {
  return res.status(200).json({
    success: true,
    data: { categories: CATEGORIES, statuses: STATUSES },
  });
});

module.exports = {
  getStats,
  getAllItems,
  updateItemStatus,
  getAllClaims,
  getAllUsers,
  adminDeleteItem,
  getAdminMeta,
};
