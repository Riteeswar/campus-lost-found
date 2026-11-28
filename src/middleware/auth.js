/**
 * src/middleware/auth.js
 * ------------------------------------------------------------------
 * Token based authentication with JSON Web Tokens.
 *
 * Flow:
 *   1. POST /api/auth/login returns { token, user }
 *   2. The browser stores the token and sends it on every request as
 *        Authorization: Bearer <token>
 *   3. `protect` verifies the signature, loads the user and attaches it
 *      to req.user so controllers can check ownership.
 *
 * Why JWT instead of express-session:
 *   - No server side session store to configure for deployment
 *   - The same API can be tested in Postman with a simple header
 *   - Stateless, so it scales horizontally without sticky sessions
 * The trade-off (documented in the README): a token cannot be revoked
 * before it expires, so the lifetime is kept short (7 days) and logout
 * simply discards the token on the client.
 * ------------------------------------------------------------------
 */

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const env = require('../config/env');

/** Sign a token for a user document. */
function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

/** Pull "Bearer <token>" out of the Authorization header. */
function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

/**
 * Require a valid token. Responds 401 when it is missing, malformed,
 * expired, or points at a user that no longer exists.
 */
const protect = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw ApiError.unauthorized('No token provided. Send "Authorization: Bearer <token>".');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    const message =
      err.name === 'TokenExpiredError'
        ? 'Session expired. Please log in again.'
        : 'Invalid token. Please log in again.';
    throw ApiError.unauthorized(message);
  }

  const user = await User.findById(payload.id);
  if (!user) throw ApiError.unauthorized('The account for this token no longer exists.');

  req.user = user;
  return next();
});

/**
 * Require the admin role. Always used AFTER protect, so req.user exists.
 */
function adminOnly(req, res, next) {
  if (!req.user) return next(ApiError.unauthorized());
  if (req.user.role !== 'admin') {
    return next(ApiError.forbidden('Admin access required.'));
  }
  return next();
}

/**
 * Attach req.user when a token is present, but never fail.
 * Used by public endpoints that show a little more when logged in.
 */
const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findById(payload.id);
    if (user) req.user = user;
  } catch (err) {
    // ignore - the request simply continues as anonymous
  }
  return next();
});

module.exports = { protect, adminOnly, optionalAuth, signToken };
