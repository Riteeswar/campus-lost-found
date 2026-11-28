/**
 * src/controllers/authController.js
 * ------------------------------------------------------------------
 * Registration, login, current user and logout.
 * ------------------------------------------------------------------
 */

const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { signToken } = require('../middleware/auth');
const { stripTags } = require('../utils/sanitize');

/**
 * @route   POST /api/auth/register
 * @access  Public
 * @body    { name, email, password, role? }
 * A self-registered account is always "user"; the role is only ever
 * elevated by the seed script or directly in the database.
 */
const register = asyncHandler(async (req, res) => {
  const name = stripTags(req.body.name);
  const email = String(req.body.email).toLowerCase().trim();
  const { password } = req.body;

  const existing = await User.findOne({ email });
  if (existing) throw ApiError.badRequest('An account with this email already exists.');

  const user = await User.create({ name, email, password });

  return res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    data: { token: signToken(user), user: user.toPublicJSON() },
  });
});

/**
 * @route   POST /api/auth/login
 * @access  Public
 * @body    { email, password }
 * The same error is returned for "no such email" and "wrong password"
 * so the endpoint cannot be used to discover registered emails.
 */
const login = asyncHandler(async (req, res) => {
  const email = String(req.body.email).toLowerCase().trim();
  const { password } = req.body;

  // password has select:false, so ask for it explicitly
  const user = await User.findOne({ email }).select('+password');
  if (!user) throw ApiError.unauthorized('Invalid email or password.');

  const isMatch = await user.comparePassword(password);
  if (!isMatch) throw ApiError.unauthorized('Invalid email or password.');

  return res.status(200).json({
    success: true,
    message: 'Logged in successfully.',
    data: { token: signToken(user), user: user.toPublicJSON() },
  });
});

/**
 * @route   GET /api/auth/me
 * @access  Private
 * Used by the frontend on page load to restore the session from the token.
 */
const getMe = asyncHandler(async (req, res) => {
  return res.status(200).json({ success: true, data: { user: req.user.toPublicJSON() } });
});

/**
 * @route   POST /api/auth/logout
 * @access  Private
 * With stateless JWTs there is nothing to destroy on the server: the
 * client deletes the token. The endpoint exists so the frontend has one
 * clear call to make and so a session-cookie variant could be added later.
 */
const logout = asyncHandler(async (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Logged out. Discard the token on the client.',
  });
});

/**
 * @route   PATCH /api/auth/me
 * @access  Private
 * Lets a user update their display name, phone or password.
 */
const updateMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!user) throw ApiError.notFound('User not found.');

  if (req.body.name !== undefined) user.name = stripTags(req.body.name);
  if (req.body.phone !== undefined) user.phone = stripTags(req.body.phone);

  if (req.body.newPassword) {
    const ok = await user.comparePassword(req.body.currentPassword || '');
    if (!ok) throw ApiError.badRequest('Current password is incorrect.');
    user.password = req.body.newPassword; // re-hashed by the pre-save hook
  }

  await user.save();
  return res.status(200).json({
    success: true,
    message: 'Profile updated.',
    data: { user: user.toPublicJSON() },
  });
});

module.exports = { register, login, getMe, logout, updateMe };
