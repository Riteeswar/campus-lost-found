/**
 * src/utils/sanitize.js
 * ------------------------------------------------------------------
 * Defence-in-depth against XSS.
 *
 * Layer 1 (this file): the API stores plain text, never HTML. Any tag
 *         or entity a user types is stripped before it reaches MongoDB.
 * Layer 2 (frontend): every value is inserted with textContent, never
 *         innerHTML, so even a stray "<script>" is shown as text.
 * Layer 3 (helmet): a Content-Security-Policy blocks inline scripts.
 * ------------------------------------------------------------------
 */

/**
 * Remove HTML tags, decode nothing, collapse whitespace and trim.
 * "<b>Blue</b> bottle <script>alert(1)</script>"
 *   -> "Blue bottle alert(1)"  (script *content* stays as harmless text)
 * For most fields we also drop script content entirely - see stripTags.
 */
function stripTags(value) {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'string') return value;

  return value
    // drop script/style blocks including their content
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ')
    // drop every remaining tag
    .replace(/<[^>]*>/g, ' ')
    // encode stray angle brackets that survived
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    // normalise whitespace
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/**
 * Escape a string so it is safe to use inside a RegExp.
 * Prevents a search like "a(b" or ".*" from breaking / abusing the query.
 */
function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when a string looks like a Mongo ObjectId (24 hex chars). */
function isObjectId(value) {
  return typeof value === 'string' && /^[0-9a-fA-F]{24}$/.test(value);
}

module.exports = { stripTags, escapeRegex, isObjectId };
