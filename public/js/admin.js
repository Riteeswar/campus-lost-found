/**
 * public/js/admin.js
 * ------------------------------------------------------------------
 * Admin dashboard:
 *   - summary statistics (items, lost vs found, claims, resolved)
 *   - every claim with approve / reject
 *   - every listing with a status dropdown and delete
 *
 * The page is only reachable for role === "admin"; the server enforces
 * the same rule with the protect + adminOnly middleware, so hiding the
 * UI is a convenience, not the security boundary.
 * ------------------------------------------------------------------
 */

import { adminApi, claimsApi } from './api.js';
import { mountHeader, requireAdmin } from './auth.js';
import { el, badge, formatDate, timeAgo, toast, confirmAction, emptyState } from './ui.js';

const admin = requireAdmin();
mountHeader('admin');

const dom = {
  stats: document.getElementById('admin-stats'),
  claimsBody: document.getElementById('claims-body'),
  itemsBody: document.getElementById('items-body'),
  claimFilter: document.getElementById('claim-filter'),
  itemSearch: document.getElementById('item-search'),
  refresh: document.getElementById('refresh-btn'),
  countClaims: document.getElementById('count-claims'),
  countItems: document.getElementById('count-items'),
  tabs: document.querySelectorAll('.tab'),
  panels: {
    claims: document.getElementById('panel-claims'),
    items: document.getElementById('panel-items'),
  },
};

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

dom.tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    dom.tabs.forEach((t) => {
      t.classList.toggle('is-active', t === tab);
      t.setAttribute('aria-selected', String(t === tab));
    });
    Object.entries(dom.panels).forEach(([key, panel]) => {
      panel.hidden = key !== tab.dataset.tab;
    });
  });
});

/* ------------------------------------------------------------------ */
/* Statistics                                                          */
/* ------------------------------------------------------------------ */

function renderStats(stats) {
  const card = (label, value, accent = false) =>
    el('div', { className: `stat-card ${accent ? 'stat-card--accent' : ''}` }, [
      el('div', { className: 'stat-card__label', text: label }),
      el('div', { className: 'stat-card__value', text: String(value) }),
    ]);

  dom.stats.replaceChildren(
    card('Total items', stats.items.total, true),
    card('Lost', stats.items.lost),
    card('Found', stats.items.found),
    card('Open', stats.items.open),
    card('Claimed', stats.items.claimed),
    card('Resolved', stats.items.resolved),
    card('Pending claims', stats.claims.pending),
    card('Registered students', stats.users.students)
  );
}

/* ------------------------------------------------------------------ */
/* Claims table                                                        */
/* ------------------------------------------------------------------ */

function claimRow(claim) {
  const actions = [];

  if (claim.status === 'Pending') {
    actions.push(
      el('button', {
        className: 'btn btn--success btn--sm',
        type: 'button',
        text: 'Approve',
        onclick: (e) => reviewClaim(claim._id, 'Approved', e.currentTarget),
      }),
      el('button', {
        className: 'btn btn--danger btn--sm',
        type: 'button',
        text: 'Reject',
        onclick: (e) => reviewClaim(claim._id, 'Rejected', e.currentTarget),
      })
    );
  } else {
    actions.push(el('span', { className: 'muted small', text: claim.reviewedBy?.name || 'Reviewed' }));
  }

  return el('tr', {}, [
    el('td', {}, [
      claim.item
        ? el('a', {
            className: 'cell-title',
            href: `/item.html?id=${claim.item._id}`,
            text: claim.item.title,
          })
        : el('span', { className: 'cell-title', text: 'Item removed' }),
      el('div', {
        className: 'cell-sub',
        text: claim.item ? `${claim.item.type} · ${claim.item.location}` : '',
      }),
    ]),
    el('td', {}, [
      el('div', { className: 'cell-title', text: claim.claimant?.name || 'Unknown' }),
      el('div', { className: 'cell-sub', text: claim.claimant?.email || '' }),
    ]),
    el('td', { style: 'max-width:320px' }, [
      el('div', { className: 'small', text: claim.message.slice(0, 120) + (claim.message.length > 120 ? '…' : '') }),
    ]),
    el('td', { className: 'small muted', text: timeAgo(claim.createdAt) }),
    el('td', {}, [badge(claim.status, claim.status)]),
    el('td', {}, [el('div', { className: 'table-actions' }, actions)]),
  ]);
}

function renderClaims(claims) {
  dom.countClaims.textContent = String(claims.length);
  if (!claims.length) {
    dom.claimsBody.replaceChildren(
      el('tr', {}, [el('td', { colspan: '6' }, [emptyState('No claims match this filter.')])])
    );
    return;
  }
  dom.claimsBody.replaceChildren(...claims.map(claimRow));
}

/* ------------------------------------------------------------------ */
/* Items table                                                         */
/* ------------------------------------------------------------------ */

function itemRow(item) {
  const statusSelect = el(
    'select',
    {
      className: 'select--inline',
      'aria-label': `Status for ${item.title}`,
      onchange: (e) => changeStatus(item._id, e.target.value, e.target),
    },
    ['Open', 'Claimed', 'Resolved'].map((s) =>
      el('option', { value: s, text: s, selected: item.status === s })
    )
  );

  return el('tr', {}, [
    el('td', {}, [
      el('a', { className: 'cell-title', href: `/item.html?id=${item._id}`, text: item.title }),
      el('div', { className: 'cell-sub', text: `${item.category} · ${formatDate(item.date)}` }),
    ]),
    el('td', {}, [badge(item.type, item.type)]),
    el('td', {}, [
      el('div', { className: 'cell-title', text: item.reportedBy?.name || 'Unknown' }),
      el('div', { className: 'cell-sub', text: item.reportedBy?.email || '' }),
    ]),
    el('td', { className: 'small', text: item.location }),
    el('td', {}, [statusSelect]),
    el('td', {}, [
      el('div', { className: 'table-actions' }, [
        el('button', {
          className: 'btn btn--danger btn--sm',
          type: 'button',
          text: 'Delete',
          onclick: (e) => deleteItem(item._id, e.currentTarget),
        }),
      ]),
    ]),
  ]);
}

function renderItems(items) {
  dom.countItems.textContent = String(items.length);
  if (!items.length) {
    dom.itemsBody.replaceChildren(
      el('tr', {}, [el('td', { colspan: '6' }, [emptyState('No listings found.')])])
    );
    return;
  }
  dom.itemsBody.replaceChildren(...items.map(itemRow));
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

async function reviewClaim(id, status, button) {
  if (!confirmAction(`${status} this claim? Approving marks the item as Claimed.`)) return;
  const original = button.textContent;
  button.disabled = true;
  button.textContent = '…';
  try {
    // Approving/rejecting reuses the same endpoint the item owner uses
    await claimsApi.update(id, { status });
    toast(`Claim ${status.toLowerCase()}.`, 'success');
    loadAll();
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
    button.textContent = original;
  }
}

async function changeStatus(id, status, select) {
  select.disabled = true;
  try {
    await adminApi.setItemStatus(id, status);
    toast(`Item marked as ${status}.`, 'success');
    loadStats();
  } catch (error) {
    toast(error.message, 'error');
    loadItems(); // restore the previous value
  } finally {
    select.disabled = false;
  }
}

async function deleteItem(id, button) {
  if (!confirmAction('Delete this listing and all of its claims?')) return;
  button.disabled = true;
  try {
    await adminApi.deleteItem(id);
    toast('Listing deleted.', 'success');
    loadAll();
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* Data loading                                                        */
/* ------------------------------------------------------------------ */

let allItems = [];

async function loadStats() {
  try {
    const res = await adminApi.stats();
    renderStats(res.data);
  } catch (error) {
    if (error.status === 403) {
      toast('Admin access required.', 'error');
      setTimeout(() => window.location.replace('/dashboard.html'), 900);
    }
  }
}

async function loadClaims() {
  try {
    const status = dom.claimFilter.value;
    const res = await adminApi.claims(status === 'all' ? {} : { status });
    renderClaims(res.data);
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function loadItems() {
  try {
    const res = await adminApi.items({ limit: 100 });
    allItems = res.data;
    applyItemSearch();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function applyItemSearch() {
  const term = dom.itemSearch.value.trim().toLowerCase();
  const filtered = term
    ? allItems.filter(
        (i) =>
          i.title.toLowerCase().includes(term) ||
          i.location.toLowerCase().includes(term) ||
          (i.reportedBy?.name || '').toLowerCase().includes(term)
      )
    : allItems;
  renderItems(filtered);
}

async function loadAll() {
  await Promise.all([loadStats(), loadClaims(), loadItems()]);
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

dom.claimFilter.addEventListener('change', loadClaims);
dom.refresh.addEventListener('click', () => {
  loadAll();
  toast('Data refreshed.', 'info', 2000);
});

let searchTimer = null;
dom.itemSearch.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(applyItemSearch, 250);
});

if (admin) loadAll();
