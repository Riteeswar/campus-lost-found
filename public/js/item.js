/**
 * public/js/item.js
 * ------------------------------------------------------------------
 * Item detail page:
 *   - shows the full report
 *   - lets a logged-in non-owner submit a claim (with proof text)
 *   - lets the owner / admin approve or reject pending claims
 *   - lets the owner edit, delete or close the item
 * ------------------------------------------------------------------
 */

import { itemsApi, claimsApi } from './api.js';
import { mountHeader, currentUser, isLoggedIn } from './auth.js';
import { el, badge, formatDate, timeAgo, toast, confirmAction, emptyState } from './ui.js';

mountHeader('browse');

const itemId = new URLSearchParams(window.location.search).get('id');
const root = document.getElementById('item-root');
const user = currentUser();

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function metaBlock(item) {
  const pair = (label, value) =>
    el('div', {}, [
      el('dt', { text: label }),
      el('dd', { text: value }),
    ]);

  return el('dl', { className: 'detail__meta' }, [
    pair('Category', item.category),
    pair('Location', item.location),
    pair('Date', formatDate(item.date)),
    pair('Reported', timeAgo(item.createdAt)),
    pair('Status', item.status),
    pair('Reported by', item.reportedBy?.name || 'Unknown'),
  ]);
}

function claimCard(claim, canManage) {
  const actions = [];

  if (canManage && claim.status === 'Pending') {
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
  }

  return el('div', { className: 'claim-card' }, [
    el('div', { className: 'claim-card__head' }, [
      el('div', {}, [
        el('div', { className: 'claim-card__who', text: claim.claimant?.name || 'A user' }),
        el('div', { className: 'claim-card__when', text: timeAgo(claim.createdAt) }),
      ]),
      el('div', { className: 'row' }, [badge(claim.status, claim.status), ...actions]),
    ]),
    el('p', { className: 'claim-card__msg', text: claim.message }),
    claim.contact
      ? el('div', { className: 'claim-card__contact', text: `Contact: ${claim.contact}` })
      : null,
    claim.reviewNote
      ? el('div', {
          className: 'claim-card__note',
          text: `Reviewer note: ${claim.reviewNote}`,
        })
      : null,
  ]);
}

function renderItem(payload) {
  const { item, claims = [], canManage } = payload;
  const isOwner = canManage && user && item.reportedBy?._id === user.id;

  const media = el('div', { className: 'detail__media' }, [
    item.imageUrl
      ? el('img', { src: item.imageUrl, alt: item.title })
      : el('span', { className: 'item-card__placeholder', text: 'No photo' }),
  ]);

  const ownerActions = canManage
    ? el('div', { className: 'row', style: 'margin-bottom:1rem' }, [
        el('a', {
          className: 'btn btn--ghost btn--sm',
          href: `/report.html?id=${item._id}`,
          text: 'Edit report',
        }),
        item.status !== 'Resolved'
          ? el('button', {
              className: 'btn btn--ghost btn--sm',
              type: 'button',
              text: 'Mark as resolved',
              onclick: (e) => resolveItem(item._id, e.currentTarget),
            })
          : null,
        el('button', {
          className: 'btn btn--danger btn--sm',
          type: 'button',
          text: 'Delete',
          onclick: () => deleteItem(item._id),
        }),
      ])
    : null;

  const body = el('div', { className: 'detail__body' }, [
    el('div', { className: 'row', style: 'margin-bottom:0.6rem' }, [
      badge(item.type, item.type),
      badge(item.status, item.status),
    ]),
    el('h1', { text: item.title }),
    el('p', { className: 'muted small', text: `Posted by ${item.reportedBy?.name || 'a user'} · ${timeAgo(item.createdAt)}` }),
    el('p', { className: 'item-card__desc', style: '-webkit-line-clamp:unset; display:block', text: item.description }),
    metaBlock(item),
    ownerActions,
  ]);

  const sidePanel = el('aside', { className: 'stack' }, [
    el('h2', { style: 'font-size:1.1rem', text: 'Claim this item' }),
    buildClaimSection(item, claims, canManage),
  ]);

  root.replaceChildren(
    el('div', { className: 'detail' }, [
      el('div', { className: 'stack' }, [media, body]),
      sidePanel,
    ])
  );
}

/**
 * The right-hand column: claim form for visitors, claim review list for
 * the owner/admin.
 */
function buildClaimSection(item, claims, canManage) {
  const blocks = [];

  /* --- claim form (only for logged-in non-owners) ---------------- */
  if (!isLoggedIn()) {
    blocks.push(
      el('div', { className: 'alert alert--info' }, [
        el('div', {}, [
          el('div', { className: 'alert__title', text: 'Log in to claim' }),
          el('div', { className: 'small' }, [
            el('a', { href: `/login.html?next=/item.html?id=${item._id}`, text: 'Log in' }),
            document.createTextNode(' or '),
            el('a', { href: '/register.html', text: 'create an account' }),
            document.createTextNode(' to submit a claim on this item.'),
          ]),
        ]),
      ])
    );
  } else if (canManage) {
    blocks.push(
      el('p', { className: 'muted small', text: 'You reported this item, so you review the claims below.' })
    );
  } else if (item.status === 'Resolved') {
    blocks.push(
      el('div', { className: 'alert alert--success' }, [
        el('div', { text: 'This item has already been resolved.' }),
      ])
    );
  } else {
    const msg = el('textarea', {
      id: 'claim-message',
      name: 'message',
      required: 'true',
      minlength: '10',
      maxlength: '1000',
      placeholder: 'Describe the item so the owner knows it is yours (marks, contents, serial number…)',
    });
    const contact = el('input', {
      type: 'text',
      id: 'claim-contact',
      name: 'contact',
      maxlength: '120',
      placeholder: 'Phone or email the owner can use (optional)',
    });
    const errBox = el('div', { id: 'claim-error' });

    const submitBtn = el('button', {
      className: 'btn btn--primary btn--block',
      type: 'submit',
      text: 'Submit claim',
    });

    const form = el('form', { className: 'stack', id: 'claim-form' }, [
      el('div', { className: 'field' }, [el('label', { for: 'claim-message', text: 'Proof / description' }), msg]),
      el('div', { className: 'field' }, [el('label', { for: 'claim-contact', text: 'Your contact (optional)' }), contact]),
      errBox,
      submitBtn,
    ]);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errBox.replaceChildren();

      if (msg.value.trim().length < 10) {
        errBox.replaceChildren(
          el('div', { className: 'alert alert--error' }, [
            el('div', { text: 'Please write at least 10 characters of proof.' }),
          ])
        );
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting…';
      try {
        await claimsApi.create(item._id, {
          message: msg.value.trim(),
          contact: contact.value.trim(),
        });
        toast('Claim submitted. The owner will review it.', 'success');
        setTimeout(() => window.location.reload(), 700);
      } catch (error) {
        errBox.replaceChildren(
          el('div', { className: 'alert alert--error' }, [el('div', { text: error.message })])
        );
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit claim';
      }
    });

    blocks.push(form);
  }

  /* --- claims received (owner / admin only) ---------------------- */
  if (canManage) {
    blocks.push(
      el('h2', { style: 'font-size:1.1rem; margin-top:1rem', text: `Claims received (${claims.length})` })
    );

    if (!claims.length) {
      blocks.push(el('p', { className: 'muted small', text: 'No claims yet on this item.' }));
    } else {
      blocks.push(...claims.map((c) => claimCard(c, canManage)));
    }
  }

  return blocks;
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

async function reviewClaim(claimId, status, button) {
  const verb = status === 'Approved' ? 'Approve' : 'Reject';
  if (!confirmAction(`${verb} this claim?`)) return;

  const original = button.textContent;
  button.disabled = true;
  button.textContent = '…';
  try {
    await claimsApi.update(claimId, { status });
    toast(`Claim ${status.toLowerCase()}.`, 'success');
    window.location.reload();
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
    button.textContent = original;
  }
}

async function resolveItem(id, button) {
  if (!confirmAction('Mark this item as resolved (returned to its owner)?')) return;
  button.disabled = true;
  try {
    const form = new FormData();
    form.append('status', 'Resolved');
    await itemsApi.update(id, form);
    toast('Item marked as resolved.', 'success');
    window.location.reload();
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
  }
}

async function deleteItem(id) {
  if (!confirmAction('Delete this report permanently? Its claims will also be removed.')) return;
  try {
    await itemsApi.remove(id);
    toast('Report deleted.', 'success');
    setTimeout(() => window.location.replace('/dashboard.html'), 600);
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

async function load() {
  if (!itemId) {
    root.replaceChildren(emptyState('No item was specified.', 'Browse listings', '/index.html'));
    return;
  }
  try {
    const res = await itemsApi.get(itemId);
    renderItem(res.data);
  } catch (error) {
    root.replaceChildren(
      emptyState(
        error.status === 404 ? 'That item no longer exists.' : error.message,
        'Back to listings',
        '/index.html'
      )
    );
  }
}

load();
