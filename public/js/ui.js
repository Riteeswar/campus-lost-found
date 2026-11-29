/**
 * public/js/ui.js
 * ------------------------------------------------------------------
 * Small, dependency-free UI helpers shared by every page.
 *
 * SECURITY NOTE: `el()` builds DOM nodes and assigns text with
 * `textContent`. Nothing in this project assigns user data to
 * innerHTML, so stored XSS is not possible even if the server-side
 * sanitiser were bypassed.
 * ------------------------------------------------------------------
 */

/**
 * Create an element.
 * @param {string} tag
 * @param {object} attrs  - className, id, dataset, on* handlers, aria-*
 * @param {Array|string|Node} children
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);

  Object.entries(attrs).forEach(([key, value]) => {
    if (value === null || value === undefined || value === false) return;

    if (key === 'className') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') throw new Error('html attribute is not allowed - use text');
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'value') node.value = value;
    else if (key === 'checked' || key === 'disabled' || key === 'selected') node[key] = Boolean(value);
    else node.setAttribute(key, value);
  });

  const appendChild = (child) => {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) {
      child.forEach(appendChild); // flatten nested arrays
      return;
    }
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  };

  appendChild(children);

  return node;
}

/** "12 Nov 2026" */
export function formatDate(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** "2 hours ago" / "3 days ago" */
export function timeAgo(value) {
  const diff = Date.now() - new Date(value).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days > 1 ? 's' : ''} ago`;
  return formatDate(value);
}

/** Badge for Lost / Found / statuses / claim states. */
export function badge(text, variant) {
  const map = {
    Lost: 'badge--lost',
    Found: 'badge--found',
    Open: 'badge--open',
    Claimed: 'badge--claimed',
    Resolved: 'badge--resolved',
    Pending: 'badge--pending',
    Approved: 'badge--approved',
    Rejected: 'badge--rejected',
    admin: 'badge--admin',
  };
  return el('span', { className: `badge ${map[variant || text] || ''}`, text });
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

let toastHost = null;

export function toast(message, type = 'info', timeout = 4000) {
  if (!toastHost) {
    toastHost = el('div', { className: 'toast-host', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastHost);
  }
  const node = el('div', { className: `toast toast--${type}`, text: message });
  toastHost.append(node);
  setTimeout(() => {
    node.classList.add('toast--out');
    setTimeout(() => node.remove(), 300);
  }, timeout);
}

/* ------------------------------------------------------------------ */
/* Loading / empty states                                              */
/* ------------------------------------------------------------------ */

export function skeletonGrid(container, count = 6) {
  container.replaceChildren(
    ...Array.from({ length: count }, () => el('div', { className: 'skeleton-card' }))
  );
}

export function emptyState(message, actionLabel, actionHref) {
  return el('div', { className: 'empty' }, [
    el('p', { className: 'empty__text', text: message }),
    actionLabel && actionHref
      ? el('a', { className: 'btn btn--primary', href: actionHref, text: actionLabel })
      : null,
  ]);
}

/** Disable a button and show a spinner label while an async action runs. */
export async function withBusy(button, busyLabel, task) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = busyLabel;
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

/** Simple confirm dialog wrapper (kept native so it always works). */
export function confirmAction(message) {
  return window.confirm(message);
}

/**
 * Build one item card. Shared by the home page and the browse page so the
 * two can never drift apart visually.
 * @param {object} item - an Item document from the API
 */
export function itemCard(item) {
  const owner = item.reportedBy?.name || 'Unknown reporter';
  const initials = (item.category || 'Other').split(' ')[0].slice(0, 2).toUpperCase();

  const media = el('div', { className: 'item-card__media' }, [
    item.imageUrl
      ? el('img', { src: item.imageUrl, alt: item.title, loading: 'lazy' })
      : el('span', { className: 'item-card__placeholder', text: initials }),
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
      el('span', { text: item.location }),
      el('span', { text: formatDate(item.date) }),
      el('span', { text: owner.split(' ')[0] }),
    ]),
  ]);

  return el('article', { className: 'item-card' }, [media, body]);
}
