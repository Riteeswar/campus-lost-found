/**
 * public/js/home.js
 * ------------------------------------------------------------------
 * Home page controller:
 *   - loads summary statistics and filter metadata
 *   - runs the search / filter / sort / pagination loop
 *   - renders item cards with safe DOM APIs
 * ------------------------------------------------------------------
 */

import { itemsApi } from './api.js';
import { mountHeader, isLoggedIn } from './auth.js';
import { el, badge, formatDate, timeAgo, skeletonGrid, emptyState, toast } from './ui.js';

const state = {
  q: '',
  type: 'all',
  category: 'all',
  location: 'all',
  status: 'all',
  sort: 'newest',
  page: 1,
  limit: 9,
};

const dom = {
  grid: document.getElementById('items-grid'),
  pagination: document.getElementById('pagination'),
  count: document.getElementById('results-count'),
  title: document.getElementById('results-title'),
  searchForm: document.getElementById('search-form'),
  searchInput: document.getElementById('search-input'),
  category: document.getElementById('filter-category'),
  location: document.getElementById('filter-location'),
  status: document.getElementById('filter-status'),
  sort: document.getElementById('filter-sort'),
  typeChips: document.getElementById('type-chips'),
  filterForm: document.getElementById('filter-form'),
  resetBtn: document.getElementById('reset-filters'),
  stats: document.getElementById('home-stats'),
};

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function itemCard(item) {
  const owner = item.reportedBy?.name || 'Unknown reporter';
  const media = el('div', { className: 'item-card__media' }, [
    item.imageUrl
      ? el('img', { src: item.imageUrl, alt: item.title, loading: 'lazy' })
      : el('span', {
          className: 'item-card__placeholder',
          text: item.category.split(' ')[0].slice(0, 2).toUpperCase(),
        }),
    el('div', { className: 'item-card__tags' }, [
      badge(item.type, item.type),
      item.status !== 'Open' ? badge(item.status, item.status) : null,
    ]),
  ]);

  const body = el('div', { className: 'item-card__body' }, [
    el('h3', { className: 'item-card__title' }, [
      el('a', { href: `/item.html?id=${item._id}`, text: item.title }),
    ]),
    el('p', { className: 'item-card__desc', text: item.description }),
    el('div', { className: 'item-card__meta' }, [
      el('span', { text: `📍 ${item.location}` }),
      el('span', { text: `🗓 ${formatDate(item.date)}` }),
      el('span', { text: `👤 ${owner.split(' ')[0]}` }),
    ]),
  ]);

  return el('article', { className: 'item-card' }, [media, body]);
}

function renderItems(items) {
  if (!items.length) {
    dom.grid.replaceChildren(
      emptyState(
        'No items match your search yet. Try a different keyword or clear the filters.',
        isLoggedIn() ? 'Report an item' : 'Sign up to report',
        isLoggedIn() ? '/report.html' : '/register.html'
      )
    );
    return;
  }
  dom.grid.replaceChildren(...items.map(itemCard));
}

function renderPagination(p) {
  if (!p || p.pages <= 1) {
    dom.pagination.replaceChildren();
    return;
  }
  const prev = el('button', {
    className: 'btn btn--ghost btn--sm',
    type: 'button',
    text: '← Previous',
    disabled: !p.hasPrev,
    onclick: () => goToPage(p.page - 1),
  });
  const next = el('button', {
    className: 'btn btn--ghost btn--sm',
    type: 'button',
    text: 'Next →',
    disabled: !p.hasNext,
    onclick: () => goToPage(p.page + 1),
  });

  dom.pagination.replaceChildren(
    prev,
    el('span', { className: 'pagination__info', text: `Page ${p.page} of ${p.pages}` }),
    next
  );
}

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

/* ------------------------------------------------------------------ */
/* Data loading                                                        */
/* ------------------------------------------------------------------ */

async function loadItems() {
  skeletonGrid(dom.grid, state.limit);
  try {
    const params = {
      q: state.q || undefined,
      type: state.type !== 'all' ? state.type : undefined,
      category: state.category !== 'all' ? state.category : undefined,
      location: state.location !== 'all' ? state.location : undefined,
      status: state.status !== 'all' ? state.status : undefined,
      sort: state.sort,
      page: state.page,
      limit: state.limit,
    };

    const res = await itemsApi.list(params);
    renderItems(res.data);
    renderPagination(res.pagination);

    const total = res.pagination?.total ?? res.data.length;
    dom.count.textContent = `${total} item${total === 1 ? '' : 's'} found`;
    dom.title.textContent = state.q
      ? `Results for “${state.q}”`
      : state.type !== 'all'
        ? `${state.type} items`
        : 'Recently reported';
  } catch (error) {
    dom.grid.replaceChildren(emptyState(error.message || 'Could not load items right now.'));
    dom.count.textContent = '';
    toast(error.message, 'error');
  }
}

async function loadMeta() {
  try {
    const res = await itemsApi.meta();
    const { categories, locations } = res.data;

    dom.category.append(
      ...categories.map((c) => el('option', { value: c, text: c }))
    );
    dom.location.append(
      ...locations.map((l) =>
        el('option', { value: l.name, text: `${l.name} (${l.count})` })
      )
    );
  } catch {
    /* the page still works with the default "all" options */
  }
}

async function loadStats() {
  try {
    const res = await itemsApi.stats();
    renderStats(res.data);
  } catch {
    dom.stats.replaceChildren();
  }
}

function goToPage(page) {
  state.page = page;
  loadItems();
  document.getElementById('items-grid').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------------------------------------------ */
/* Event wiring                                                        */
/* ------------------------------------------------------------------ */

// Debounced live search - one request per pause in typing, not per keystroke
let searchTimer = null;
dom.searchInput.addEventListener('input', (event) => {
  const value = event.target.value.trim();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.q = value;
    state.page = 1;
    loadItems();
  }, 350);
});

dom.searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  clearTimeout(searchTimer);
  state.q = dom.searchInput.value.trim();
  state.page = 1;
  loadItems();
});

dom.typeChips.addEventListener('click', (event) => {
  const chip = event.target.closest('.chip');
  if (!chip) return;
  dom.typeChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-active'));
  chip.classList.add('is-active');
  state.type = chip.dataset.type;
  state.page = 1;
  loadItems();
});

[dom.category, dom.location, dom.status, dom.sort].forEach((select) => {
  select.addEventListener('change', () => {
    state.category = dom.category.value;
    state.location = dom.location.value;
    state.status = dom.status.value;
    state.sort = dom.sort.value;
    state.page = 1;
    loadItems();
  });
});

dom.filterForm.addEventListener('submit', (event) => event.preventDefault());

dom.resetBtn.addEventListener('click', (event) => {
  event.preventDefault();
  Object.assign(state, {
    q: '',
    type: 'all',
    category: 'all',
    location: 'all',
    status: 'all',
    sort: 'newest',
    page: 1,
  });
  dom.searchInput.value = '';
  dom.category.value = 'all';
  dom.location.value = 'all';
  dom.status.value = 'all';
  dom.sort.value = 'newest';
  dom.typeChips.querySelectorAll('.chip').forEach((c) =>
    c.classList.toggle('is-active', c.dataset.type === 'all')
  );
  loadItems();
});

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

mountHeader('home');
loadMeta();
loadStats();

// If the user arrived with ?q=... (e.g. from a duplicate-alert link), honour it
const initialQuery = new URLSearchParams(window.location.search).get('q');
if (initialQuery) {
  dom.searchInput.value = initialQuery;
  state.q = initialQuery;
}

loadItems();
