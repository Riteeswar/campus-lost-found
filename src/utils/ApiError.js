/**
 * src/utils/ApiError.js
 * ------------------------------------------------------------------
 * A small custom error class that carries the HTTP status code with
 * the message. Controllers throw ApiError and the central error
 * handler turns it into a JSON response - no res.status() sprinkled
 * through business logic.
 * ------------------------------------------------------------------
 */

class ApiError extends Error {
  /**
   * @param {number} statusCode - HTTP status (400, 401, 403, 404, ...)
   * @param {string} message    - human readable message sent to the client
   * @param {Array}  errors     - optional field-level details
   */
  constructor(statusCode, message, errors = undefined) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true; // expected error, safe to show the message
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, errors) {
    return new ApiError(400, message, errors);
  }

  static unauthorized(message = 'Authentication required') {
    return new ApiError(401, message);
  }

  static forbidden(message = 'You are not allowed to perform this action') {
    return new ApiError(403, message);
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, message);
  }
}

module.exports = ApiError;
