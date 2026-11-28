/**
 * src/utils/asyncHandler.js
 * ------------------------------------------------------------------
 * Express 4 does not forward rejected promises from async handlers to
 * the error middleware. This wrapper catches the rejection and calls
 * next(err), so controllers can use plain async/await with no try/catch
 * in every single route.
 * ------------------------------------------------------------------
 */

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
