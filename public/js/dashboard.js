/**
 * public/js/dashboard.js
 * ------------------------------------------------------------------
 * User dashboard:
 *   Tab 1  My reports        - edit / delete / view claims on my items
 *   Tab 2  Claims I sent     - status of claims I submitted elsewhere
 *   Tab 3  Claims received   - approve / reject claims on my items
 * ------------------------------------------------------------------
 */

import { itemsApi, claimsApi } from './api.js';
import { mountHeader, requireAuth, currentUser } from './auth.js';
import { el, badge, formatDate, timeAgo, toast, confirmAction, emptyState } from './ui.js';

const user = requireAuth();
mountHeader('dashboard');

const dom = {
  greeting: document.getElementById('greeting'),
  stats: document.getElementById('dash-stats'),
  myItemsBody: document.getElementById('my-items-body'),
  sent: document.getElementById('sent-claims'),
  received: document.getElementById('received-claims'),
  countItems: document.getElementById('count-items'),
  countSent: document.getElementById('count-sent'),
  countReceived: document.getElementById('count-received'),
  tabs: document.querySelectorAll('.tab'),
  panels: {
    items: document.getElementById('panel-items'),
    sent: document.getElementById('panel-sent'),
    received: document.getElementById('panel-received'),
  },
};

if (user) {
  dom.greeting.textContent = `Hello, ${user.name.split(' ')[0]}`;
}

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
/* Stats                                                               */
/* ------------------------------------------------------------------ */

function renderStats(items, sent, received) {
  const count = (arr, predicate) => arr.filter(predicate).length;

  const card = (label, value, accent = false) =>
    el('div', { className: `stat-card ${accent ? 'stat-card--accent' : ''}` }, [
      el('div', { className: 'stat-card__label', text: label }),
      el('div', { className: 'stat-card__value', text: String(value) }),
    ]);

  dom.stats.replaceChildren(
    card('My reports', items.length, true),
    card('Still open', count(items, (i) => i.status === 'Open')),
    card('Claims sent', sent.length),
    card('Claims received', received.length),
    card('Pending decisions', count(received, (c) => c.status === 'Pending'))
  );
}

/* ------------------------------------------------------------------ */
/* Tab 1 - my reports                                                  */
/* ------------------------------------------------------------------ */

function itemRow(item) {
  const claimsCell = item.pendingClaims
    ? el('span', { className: 'badge badge--pending', text: `${item.pendingClaims} new` })
    : el('span', { className: 'muted small', text: `${item.claimCount || 0} total` });

  return el('tr', {}, [
    el('td', {}, [
      el('div', { className: 'cell-title' }, [
        el('a', { href: `/item.html?id=${item._id}`, text: item.title }),
      ]),
      el('div', { className: 'cell-sub', text: `${item.category} · ${formatDate(item.date)}` }),
    ]),
    el('td', {}, [badge(item.type, item.type)]),
    el('td', { text: item.location }),
    el('td', {}, [badge(item.status, item.status)]),
    el('td', {}, [claimsCell]),
    el('td', {}, [
      el('div', { className: 'table-actions' }, [
        el('a', {
          className: 'btn btn--ghost btn--sm',
          href: `/report.html?id=${item._id}`,
          text: 'Edit',
        }),
        el('a', {
          className: 'btn btn--ghost btn--sm',
          href: `/item.html?id=${item._id}`,
          text: 'Claims',
        }),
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
    dom.myItemsBody.replaceChildren(
      el('tr', {}, [
        el('td', { colspan: '6' }, [
          emptyState('You have not reported any items yet.', 'Report your first item', '/report.html'),
        ]),
      ])
    );
    return;
  }
  dom.myItemsBody.replaceChildren(...items.map(itemRow));
}

async function deleteItem(id, button) {
  if (!confirmAction('Delete this report? This cannot be undone.')) return;
  button.disabled = true;
  try {
    await itemsApi.remove(id);
    toast('Report deleted.', 'success');
    loadAll();
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* Tabs 2 and 3 - claims                                               */
/* ------------------------------------------------------------------ */

function claimCard(claim, mode) {
  const actions = [];

  if (mode === 'received' && claim.status === 'Pending') {
    actions.push(
      el('button', {
        className: 'btn btn--success btn--sm',
        type: 'button',
        text: 'Approve',
        onclick: (e) => review(claim._id, 'Approved', e.currentTarget),
      }),
      el('button', {
        className: 'btn btn--danger btn--sm',
        type: 'button',
        text: 'Reject',
        onclick: (e) => review(claim._id, 'Rejected', e.currentTarget),
      })
    );
  }

  if (mode === 'sent' && claim.status === 'Pending') {
    actions.push(
      el('button', {
        className: 'btn btn--ghost btn--sm',
        type: 'button',
        text: 'Withdraw',
        onclick: (e) => withdraw(claim._id, e.currentTarget),
      })
    );
  }

  const itemLink = claim.item
    ? el('a', { href: `/item.html?id=${claim.item._id}`, text: claim.item.title })
    : el('span', { text: 'Item removed' });

  return el('div', { className: 'claim-card' }, [
    el('div', { className: 'claim-card__head' }, [
      el('div', {}, [
        el('div', { className: 'claim-card__who' }, [itemLink]),
        el('div', {
          className: 'claim-card__when',
          text:
            mode === 'received'
              ? `From ${claim.claimant?.name || 'a user'} · ${timeAgo(claim.createdAt)}`
              : `Submitted ${timeAgo(claim.createdAt)}`,
        }),
      ]),
      el('div', { className: 'row' }, [badge(claim.status, claim.status), ...actions]),
    ]),
    el('p', { className: 'claim-card__msg', text: claim.message }),
    claim.contact
      ? el('div', { className: 'claim-card__contact', text: `Contact: ${claim.contact}` })
      : null,
    claim.reviewNote
      ? el('div', { className: 'claim-card__note', text: `Reviewer note: ${claim.reviewNote}` })
      : null,
  ]);
}

function renderClaims(container, claims, mode) {
  if (!claims.length) {
    container.replaceChildren(
      emptyState(
        mode === 'sent'
          ? 'You have not claimed any items yet.'
          : 'Nobody has claimed your items yet.',
        mode === 'sent' ? 'Browse items' : 'Report an item',
        mode === 'sent' ? '/index.html' : '/report.html'
      )
    );
    return;
  }
  container.replaceChildren(...claims.map((c) => claimCard(c, mode)));
}

async function review(claimId, status, button) {
  if (!confirmAction(`${status === 'Approved' ? 'Approve' : 'Reject'} this claim?`)) return;
  const original = button.textContent;
  button.disabled = true;
  button.textContent = '…';
  try {
    await claimsApi.update(claimId, { status });
    toast(`Claim ${status.toLowerCase()}.`, 'success');
    loadAll();
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
    button.textContent = original;
  }
}

async function withdraw(claimId, button) {
  if (!confirmAction('Withdraw this claim?')) return;
  button.disabled = true;
  try {
    await claimsApi.remove(claimId);
    toast('Claim withdrawn.', 'success');
    loadAll();
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

async function loadAll() {
  try {
    const [itemsRes, sentRes, receivedRes] = await Promise.all([
      itemsApi.mine(),
      claimsApi.mine(),
      claimsApi.received(),
    ]);

    renderStats(itemsRes.data, sentRes.data, receivedRes.data);
    renderItems(itemsRes.data);
    renderClaims(dom.sent, sentRes.data, 'sent');
    renderClaims(dom.received, receivedRes.data, 'received');

    dom.countSent.textContent = String(sentRes.data.length);
    dom.countReceived.textContent = String(receivedRes.data.length);
  } catch (error) {
    if (error.status === 401) {
      window.location.replace('/login.html');
      return;
    }
    toast(error.message || 'Could not load your dashboard.', 'error');
  }
}

if (currentUser()) loadAll();
