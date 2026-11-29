/**
 * public/js/home.js
 * ------------------------------------------------------------------
 * Landing page controller:
 *   - summary counters in the dark hero
 *   - category shortcuts with live counts
 *   - the six most recent reports
 *
 * The full search / filter / pagination experience lives on browse.html
 * (public/js/browse.js); the hero search form simply GETs that page.
 * ------------------------------------------------------------------
 */

import { itemsApi } from './api.js';
import { mountHeader, isLoggedIn } from './auth.js';
import { el, itemCard, skeletonGrid, emptyState, toast } from './ui.js';

mountHeader('home');

const dom = {
  stats: document.getElementById('home-stats'),
  categories: document.getElementById('category-grid'),
  recent: document.getElementById('recent-grid'),
};

/* ------------------------------------------------------------------ */
/* Hero counters                                                       */
/* ------------------------------------------------------------------ */

function renderStats(stats) {
  const card = (value, label) =>
    el('div', { className: 'stat' }, [
      el('div', { className: 'stat__value', text: String(value) }),
      el('div', { className: 'stat__label', text: label }),
    ]);

  dom.stats.replaceChildren(
    card(stats.total, 'Total reports'),
    card(stats.lost, 'Lost'),
    card(stats.found, 'Found'),
    card(stats.resolved, 'Reunited')
  );
}

async function loadStats() {
  try {
    const res = await itemsApi.stats();
    renderStats(res.data);
  } catch {
    dom.stats.replaceChildren();
  }
}

/* ------------------------------------------------------------------ */
/* Category shortcuts                                                  */
/* ------------------------------------------------------------------ */

async function loadCategories() {
  try {
    const res = await itemsApi.meta();
    const { categories, counts } = res.data;
    const byCategory = counts?.byCategory || {};

    dom.categories.replaceChildren(
      ...categories.map((name) =>
        el(
          'a',
          {
            className: 'cat-tile',
            href: `/browse.html?category=${encodeURIComponent(name)}`,
          },
          [
            el('span', { className: 'cat-tile__label', text: name }),
            el('span', {
              className: 'cat-tile__count',
              text: `${byCategory[name] || 0} report${byCategory[name] === 1 ? '' : 's'}`,
            }),
          ]
        )
      )
    );
  } catch {
    dom.categories.replaceChildren();
  }
}

/* ------------------------------------------------------------------ */
/* Recent items                                                        */
/* ------------------------------------------------------------------ */

async function loadRecent() {
  skeletonGrid(dom.recent, 6);
  try {
    const res = await itemsApi.list({ sort: 'newest', limit: 6 });
    if (!res.data.length) {
      dom.recent.replaceChildren(
        emptyState(
          'No items have been reported yet.',
          isLoggedIn() ? 'Report the first one' : 'Create an account',
          isLoggedIn() ? '/report.html' : '/register.html'
        )
      );
      return;
    }
    dom.recent.replaceChildren(...res.data.map(itemCard));
  } catch (error) {
    dom.recent.replaceChildren(emptyState(error.message || 'Could not load recent items.'));
    toast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

loadStats();
loadCategories();
loadRecent();
