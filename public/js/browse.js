/**
 * public/js/browse.js
 * ------------------------------------------------------------------
 * Browse page controller: keyword search + category, location, type and
 * status filters + date sorting + pagination.
 *
 * All state lives in one object and every control writes to it, so the
 * URL (which the home page and the duplicate-alert links use) is the
 * single source of truth on first load.
 * ------------------------------------------------------------------
 */

import { itemsApi } from './api.js';
import { mountHeader, isLoggedIn } from './auth.js';
import { el, itemCard, skeletonGrid, emptyState, toast } from './ui.js';

mountHeader('browse');

const params = new URLSearchParams(window.location.search);

const state = {
  q: params.get('q') || '',
  type: params.get('type') || 'all',
  category: params.get('category') || 'all',
  location: params.get('location') || 'all',
  status: params.get('status') || 'all',
  sort: params.get('sort') || 'newest',
  page: Number(params.get('page')) || 1,
  limit: 9,
};

const dom = {
  grid: document.getElementById('items-grid'),
  pagination: document.getElementById('pagination'),
  count: document.getElementById('results-count'),
  title: document.getElementById('results-title'),
  searchInput: document.getElementById('search-input'),
  category: document.getElementById('filter-category'),
  location: document.getElementById('filter-location'),
  status: document.getElementById('filter-status'),
  sort: document.getElementById('filter-sort'),
  typeChips: document.getElementById('type-chips'),
  filterForm: document.getElementById('filter-form'),
  resetBtn: document.getElementById('reset-filters'),
};

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function renderItems(items) {
  if (!items.length) {
    dom.grid.replaceChildren(
      emptyState(
        'No items match your search. Try a different keyword or clear the filters.',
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

/* ------------------------------------------------------------------ */
/* Data loading                                                        */
/* ------------------------------------------------------------------ */

/** Keep the address bar in step with the filters, so results are shareable. */
function syncUrl() {
  const next = new URLSearchParams();
  if (state.q) next.set('q', state.q);
  ['type', 'category', 'location', 'status'].forEach((key) => {
    if (state[key] !== 'all') next.set(key, state[key]);
  });
  if (state.sort !== 'newest') next.set('sort', state.sort);
  if (state.page > 1) next.set('page', String(state.page));

  const query = next.toString();
  window.history.replaceState({}, '', query ? `?${query}` : window.location.pathname);
}

async function loadItems() {
  skeletonGrid(dom.grid, state.limit);
  try {
    const res = await itemsApi.list({
      q: state.q || undefined,
      type: state.type !== 'all' ? state.type : undefined,
      category: state.category !== 'all' ? state.category : undefined,
      location: state.location !== 'all' ? state.location : undefined,
      status: state.status !== 'all' ? state.status : undefined,
      sort: state.sort,
      page: state.page,
      limit: state.limit,
    });

    renderItems(res.data);
    renderPagination(res.pagination);

    const total = res.pagination?.total ?? res.data.length;
    dom.count.textContent = `${total} item${total === 1 ? '' : 's'} found`;
    dom.title.textContent = state.q
      ? `Results for “${state.q}”`
      : state.type !== 'all'
        ? `${state.type} items`
        : 'Recently reported';

    syncUrl();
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

    dom.category.append(...categories.map((c) => el('option', { value: c, text: c })));
    dom.location.append(
      ...locations.map((l) => el('option', { value: l.name, text: `${l.name} (${l.count})` }))
    );

    // Restore any filter that arrived in the URL
    dom.searchInput.value = state.q;
    if (categories.includes(state.category)) dom.category.value = state.category;
    dom.status.value = state.status;
    dom.sort.value = state.sort;
    dom.typeChips.querySelectorAll('.chip').forEach((chip) =>
      chip.classList.toggle('is-active', chip.dataset.type === state.type)
    );

    // Locations are dynamic, so match the URL value against what exists
    const match = locations.find((l) => l.name.toLowerCase() === state.location.toLowerCase());
    if (match) dom.location.value = match.name;
  } catch {
    /* the page still works with the default "all" options */
  }
}

function goToPage(page) {
  state.page = page;
  loadItems();
  dom.grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------------------------------------------ */
/* Event wiring                                                        */
/* ------------------------------------------------------------------ */

// Debounced live search: one request per pause in typing, not per keystroke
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

dom.filterForm.addEventListener('submit', (event) => {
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

dom.searchInput.value = state.q;
loadMeta();
loadItems();
