/**
 * src/controllers/itemController.js
 * ------------------------------------------------------------------
 * CRUD + search for lost & found reports.
 *
 * Every response uses the same envelope so the frontend can rely on it:
 *   { success: true, message?: string, data: ..., pagination?: {...} }
 * ------------------------------------------------------------------
 */

const Item = require('../models/Item');
const { CATEGORIES, STATUSES } = require('../models/Item');
const Claim = require('../models/Claim');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { stripTags, escapeRegex, isObjectId } = require('../utils/sanitize');
const { findPossibleDuplicates } = require('../utils/duplicates');
const { removeUploadedFile } = require('../middleware/upload');

/** Only these keys may be written from a request body. */
const EDITABLE_FIELDS = ['title', 'description', 'category', 'location', 'date', 'type'];

/**
 * Build the Mongo filter from the query string.
 * Shared by GET /api/items and GET /api/admin/items so both behave the same.
 */
function buildItemFilter(query, { includeOwner = false } = {}) {
  const filter = {};

  // 1. Keyword search across title, description and location
  if (query.q && String(query.q).trim()) {
    const term = new RegExp(escapeRegex(String(query.q).trim()), 'i');
    filter.$or = [{ title: term }, { description: term }, { location: term }];
  }

  // 2. Category (exact, only known values)
  if (query.category && query.category !== 'all') {
    if (!CATEGORIES.includes(query.category)) {
      throw ApiError.badRequest(`Invalid category. Allowed: ${CATEGORIES.join(', ')}`);
    }
    filter.category = query.category;
  }

  // 3. Campus building / location (partial, case-insensitive)
  if (query.location && query.location !== 'all') {
    filter.location = { $regex: escapeRegex(String(query.location).trim()), $options: 'i' };
  }

  // 4. Listing type
  if (query.type && query.type !== 'all') {
    const type = String(query.type);
    if (!['Lost', 'Found'].includes(type)) {
      throw ApiError.badRequest('Invalid type. Allowed: Lost, Found');
    }
    filter.type = type;
  }

  // 5. Item status
  if (query.status && query.status !== 'all') {
    if (!STATUSES.includes(query.status)) {
      throw ApiError.badRequest(`Invalid status. Allowed: ${STATUSES.join(', ')}`);
    }
    filter.status = query.status;
  }

  // 6. Owner filter (dashboard / admin)
  if (includeOwner && query.owner) {
    if (!isObjectId(query.owner)) throw ApiError.badRequest('Invalid owner id.');
    filter.reportedBy = query.owner;
  }

  return filter;
}

/**
 * Sort map. "newest"/"oldest" sort by when the report was created,
 * "event_newest"/"event_oldest" sort by the date the item was actually
 * lost or found - the custom date-sorting feature.
 */
function buildSort(sortParam) {
  switch (sortParam) {
    case 'oldest':
      return { createdAt: 1 };
    case 'event_newest':
      return { date: -1, createdAt: -1 };
    case 'event_oldest':
      return { date: 1, createdAt: 1 };
    case 'newest':
    default:
      return { createdAt: -1 };
  }
}

/**
 * @route   GET /api/items
 * @access  Public
 * @query   q, category, location, type, status, sort, page, limit
 */
const listItems = asyncHandler(async (req, res) => {
  const filter = buildItemFilter(req.query);

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Item.find(filter)
      .populate('reportedBy', 'name email role')
      .sort(buildSort(req.query.sort))
      .skip(skip)
      .limit(limit),
    Item.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    count: items.length,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
      hasNext: page * limit < total,
      hasPrev: page > 1,
    },
    data: items,
  });
});

/**
 * @route   GET /api/items/meta
 * @access  Public
 * Powers the filter dropdowns: the fixed category list plus the campus
 * locations that actually exist in the database, with item counts.
 */
const getItemMeta = asyncHandler(async (req, res) => {
  const [locations, byType, byStatus, byCategory] = await Promise.all([
    Item.aggregate([
      { $group: { _id: '$location', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]),
    Item.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
    Item.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Item.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
  ]);

  const toMap = (rows) =>
    rows.reduce((acc, row) => ({ ...acc, [row._id]: row.count }), {});

  return res.status(200).json({
    success: true,
    data: {
      categories: CATEGORIES,
      statuses: STATUSES,
      locations: locations.map((l) => ({ name: l._id, count: l.count })),
      counts: { byType: toMap(byType), byStatus: toMap(byStatus), byCategory: toMap(byCategory) },
    },
  });
});

/**
 * @route   GET /api/items/duplicates
 * @access  Public
 * CUSTOM FEATURE - preview the duplicate check before the form is submitted.
 * @query   title, category, location, type
 */
const checkDuplicates = asyncHandler(async (req, res) => {
  const { title = '', category, location = '', type } = req.query;
  if (!category || !type) {
    throw ApiError.badRequest('category and type are required to check for duplicates.');
  }
  if (!CATEGORIES.includes(category)) {
    throw ApiError.badRequest('Invalid category.');
  }

  const matches = await findPossibleDuplicates(Item, {
    title: stripTags(String(title)),
    category,
    location: stripTags(String(location)),
    type,
  });

  return res.status(200).json({
    success: true,
    count: matches.length,
    message:
      matches.length > 0
        ? `${matches.length} similar recent listing(s) found. Check them before posting.`
        : 'No similar listings found.',
    data: matches,
  });
});

/**
 * @route   GET /api/items/mine
 * @access  Private
 * The logged-in user's own reports for the dashboard.
 */
const getMyItems = asyncHandler(async (req, res) => {
  const items = await Item.find({ reportedBy: req.user._id }).sort({ createdAt: -1 });

  // One aggregation gives both the total and the pending claim count per item,
  // which the dashboard shows as "3 total" / "2 new".
  const grouped = await Claim.aggregate([
    { $match: { item: { $in: items.map((i) => i._id) } } },
    { $group: { _id: { item: '$item', status: '$status' }, count: { $sum: 1 } } },
  ]);

  const totals = {};
  const pending = {};
  grouped.forEach((row) => {
    const id = row._id.item.toString();
    totals[id] = (totals[id] || 0) + row.count;
    if (row._id.status === 'Pending') pending[id] = row.count;
  });

  return res.status(200).json({
    success: true,
    count: items.length,
    data: items.map((item) => {
      const id = item._id.toString();
      return {
        ...item.toObject(),
        claimCount: totals[id] || 0,
        pendingClaims: pending[id] || 0,
      };
    }),
  });
});

/**
 * @route   GET /api/items/:id
 * @access  Public
 * Claims are only included for the item owner and admins.
 */
const getItemById = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw ApiError.badRequest('Invalid item id.');

  const item = await Item.findById(req.params.id).populate('reportedBy', 'name email role');
  if (!item) throw ApiError.notFound('Item not found.');

  const isOwner = req.user && item.reportedBy && item.reportedBy._id.equals(req.user._id);
  const isAdmin = req.user && req.user.role === 'admin';

  const payload = { item, claims: [], canManage: Boolean(isOwner || isAdmin) };

  if (isOwner || isAdmin) {
    payload.claims = await Claim.find({ item: item._id })
      .populate('claimant', 'name email phone')
      .populate('reviewedBy', 'name')
      .sort({ createdAt: -1 });
  }

  return res.status(200).json({ success: true, data: payload });
});

/**
 * @route   POST /api/items
 * @access  Private (multipart/form-data when an image is attached)
 */
const createItem = asyncHandler(async (req, res) => {
  const body = req.body || {};

  // Accept an uploaded file OR an external image URL, never both.
  let imageUrl = null;
  if (req.file) {
    imageUrl = `/uploads/${req.file.filename}`;
  } else if (body.imageUrl && /^https?:\/\//i.test(body.imageUrl)) {
    imageUrl = String(body.imageUrl).trim();
  }

  const item = await Item.create({
    title: stripTags(body.title),
    description: stripTags(body.description),
    category: body.category,
    location: stripTags(body.location),
    date: body.date,
    type: body.type,
    imageUrl,
    reportedBy: req.user._id,
  });

  // CUSTOM FEATURE: non-blocking duplicate alert returned with the new item.
  const possibleDuplicates = await findPossibleDuplicates(Item, {
    title: item.title,
    category: item.category,
    location: item.location,
    type: item.type,
  }).catch(() => []); // never fail a successful create because of the hint

  await item.populate('reportedBy', 'name email role');

  return res.status(201).json({
    success: true,
    message: 'Report submitted successfully.',
    data: item,
    possibleDuplicates: possibleDuplicates.filter(
      (dup) => dup._id.toString() !== item._id.toString()
    ),
  });
});

/**
 * @route   PUT /api/items/:id  and  PATCH /api/items/:id
 * @access  Private (owner or admin)
 */
const updateItem = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw ApiError.badRequest('Invalid item id.');

  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('Item not found.');

  const isOwner = item.reportedBy.equals(req.user._id);
  const isAdmin = req.user.role === 'admin';
  if (!isOwner && !isAdmin) {
    throw ApiError.forbidden('You can only edit your own reports.');
  }

  const body = req.body || {};

  // Copy only whitelisted, sanitized fields
  EDITABLE_FIELDS.forEach((field) => {
    if (body[field] === undefined) return;
    const value = ['title', 'description', 'location'].includes(field)
      ? stripTags(body[field])
      : body[field];
    item[field] = value;
  });

  // Status can only move forward through the lifecycle
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) {
      throw ApiError.badRequest(`Invalid status. Allowed: ${STATUSES.join(', ')}`);
    }
    item.status = body.status;
  }

  // Replace the image if a new file arrived, cleaning up the old one
  if (req.file) {
    removeUploadedFile(item.imageUrl);
    item.imageUrl = `/uploads/${req.file.filename}`;
  } else if (body.imageUrl !== undefined) {
    if (body.imageUrl === '' || body.imageUrl === null) {
      removeUploadedFile(item.imageUrl);
      item.imageUrl = null;
    } else if (/^https?:\/\//i.test(body.imageUrl)) {
      item.imageUrl = String(body.imageUrl).trim();
    }
  }

  await item.save();
  await item.populate('reportedBy', 'name email role');

  return res.status(200).json({
    success: true,
    message: 'Report updated successfully.',
    data: item,
  });
});

/**
 * @route   DELETE /api/items/:id
 * @access  Private (owner or admin)
 * Removing an item also removes its claims and its uploaded image.
 */
const deleteItem = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw ApiError.badRequest('Invalid item id.');

  const item = await Item.findById(req.params.id);
  if (!item) throw ApiError.notFound('Item not found.');

  const isOwner = item.reportedBy.equals(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only delete your own reports.');
  }

  await Promise.all([Claim.deleteMany({ item: item._id }), Item.deleteOne({ _id: item._id })]);
  removeUploadedFile(item.imageUrl);

  return res.status(200).json({ success: true, message: 'Report deleted successfully.' });
});

/**
 * @route   GET /api/items/stats/summary  (public, used by the home page banner)
 * @access  Public
 */
const getPublicStats = asyncHandler(async (req, res) => {
  const [total, lost, found, resolved] = await Promise.all([
    Item.countDocuments(),
    Item.countDocuments({ type: 'Lost' }),
    Item.countDocuments({ type: 'Found' }),
    Item.countDocuments({ status: 'Resolved' }),
  ]);

  return res.status(200).json({
    success: true,
    data: { total, lost, found, resolved },
  });
});

module.exports = {
  listItems,
  getItemMeta,
  getPublicStats,
  checkDuplicates,
  getMyItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
  buildItemFilter,
  buildSort,
};
