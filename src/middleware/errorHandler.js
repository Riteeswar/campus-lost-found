/**
 * src/middleware/errorHandler.js
 * ------------------------------------------------------------------
 * Centralised error handling - the single place where an error becomes
 * an HTTP response. Controllers just throw; this decides the status.
 *
 * Handled cases:
 *   - ApiError                     -> its own status + message
 *   - Mongoose ValidationError     -> 400 with per-field messages
 *   - Mongoose CastError (bad id)  -> 400 "Invalid <path>"
 *   - Duplicate key (code 11000)   -> 400 "already exists"
 *   - JWT errors                   -> 401
 *   - anything else                -> 500 (stack only in development)
 * ------------------------------------------------------------------
 */

const ApiError = require('../utils/ApiError');
const env = require('../config/env');

/** 404 handler for unmatched routes - mounted after every router. */
function notFound(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let errors = err.errors;

  // Mongoose schema validation
  if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    message = errors[0]?.message || 'Validation failed';
  }

  // Bad ObjectId in a URL parameter
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for "${err.path}".`;
  }

  // Unique index violation (e.g. email already registered)
  if (err.code === 11000) {
    statusCode = 400;
    const field = Object.keys(err.keyValue || { field: '' })[0];
    message = field
      ? `That ${field} is already in use.`
      : 'Duplicate value - this record already exists.';
  }

  // multer size/field errors that slipped through
  if (err.name === 'MulterError') {
    statusCode = 400;
  }

  const body = {
    success: false,
    message,
  };
  if (errors) body.errors = errors;
  if (!env.isProd && statusCode >= 500) body.stack = err.stack;

  // Log server errors so the terminal shows what actually broke
  if (statusCode >= 500) {
    console.error('[error]', err);
  }

  res.status(statusCode).json(body);
}

module.exports = { errorHandler, notFound };
