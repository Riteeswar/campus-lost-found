/**
 * src/middleware/validate.js
 * ------------------------------------------------------------------
 * Turns express-validator results into one clean 400 response:
 *
 *   {
 *     "success": false,
 *     "message": "Validation failed",
 *     "errors": [{ "field": "email", "message": "Valid email required" }]
 *   }
 * ------------------------------------------------------------------
 */

const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const errors = result.array().map((e) => ({
    field: e.path || e.param,
    message: e.msg,
  }));

  // First message becomes the headline so Postman shows something useful.
  return next(new ApiError(400, errors[0].message, errors));
}

module.exports = validate;
