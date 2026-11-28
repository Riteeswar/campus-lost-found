/**
 * src/utils/duplicates.js
 * ------------------------------------------------------------------
 * CUSTOM FEATURE - duplicate item alert.
 *
 * When a student submits a report, the portal looks for existing
 * listings that probably describe the same thing and shows a
 * non-blocking suggestion ("3 similar items found - check them first").
 *
 * Scoring (kept deliberately simple so it is easy to explain in a viva):
 *   +3  opposite listing type   (a LOST report vs an existing FOUND report)
 *   +2  same category
 *   +2  same / overlapping campus location
 *   +1  created within the last 7 days
 *   +1  item title shares a meaningful word with the new title
 *
 * Only listings from the last 45 days are considered - older reports
 * are not useful as a "maybe this is your item" hint.
 * ------------------------------------------------------------------
 */

const { escapeRegex } = require('./sanitize');

const LOOKBACK_DAYS = 45;
const DUPLICATE_THRESHOLD = 4; // score needed to be shown as "similar"
const MAX_RESULTS = 5;

/** Words too common to be a useful match signal. */
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'with',
  'my', 'is', 'it', 'this', 'that', 'near', 'from', 'black', 'new', 'old',
]);

/** Lowercase, strip punctuation, split, drop stop words and short words. */
function tokenize(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

/** Jaccard-style overlap between two word lists. */
function wordsOverlap(a, b) {
  const setA = new Set(tokenize(a));
  const setB = new Set(tokenize(b));
  if (setA.size === 0 || setB.size === 0) return false;
  for (const word of setA) {
    if (setB.has(word)) return true;
  }
  return false;
}

/**
 * Find listings that probably match a report being created.
 * @param {object} Item   - Mongoose Item model
 * @param {object} input  - { title, category, location, type }
 * @returns {Promise<Array>} up to 5 candidate items with a `matchScore`
 */
async function findPossibleDuplicates(Item, input) {
  const { title = '', category, location = '', type } = input;

  const since = new Date();
  since.setDate(since.getDate() - LOOKBACK_DAYS);

  // Broad database filter: same category OR a similar location, recent.
  const locationWord = location.split(/[,\-–]/)[0].trim();
  const filter = {
    createdAt: { $gte: since },
    $or: [
      { category },
      ...(locationWord
        ? [{ location: { $regex: escapeRegex(locationWord), $options: 'i' } }]
        : []),
    ],
  };

  const candidates = await Item.find(filter)
    .populate('reportedBy', 'name')
    .sort({ createdAt: -1 })
    .limit(40)
    .lean();

  const scored = candidates
    .map((item) => {
      let score = 0;

      if (type && item.type && item.type !== type) score += 3;
      if (item.category === category) score += 2;
      if (locationWord && item.location.toLowerCase().includes(locationWord.toLowerCase())) {
        score += 2;
      }

      const ageDays = (Date.now() - new Date(item.createdAt).getTime()) / 86400000;
      if (ageDays <= 7) score += 1;
      if (wordsOverlap(title, item.title)) score += 1;

      return { ...item, matchScore: score };
    })
    .filter((item) => item.matchScore >= DUPLICATE_THRESHOLD)
    .sort((a, b) => b.matchScore - a.matchScore || new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, MAX_RESULTS);

  return scored;
}

module.exports = { findPossibleDuplicates, wordsOverlap, tokenize };
