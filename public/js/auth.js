/**
 * public/js/auth.js
 * ------------------------------------------------------------------
 * Session helpers plus the shared page header.
 *
 * The header is built here (not repeated in every HTML file) so the
 * navigation always matches the real session:
 *   guests   : Home · Browse Items · Report Lost · Report Found · Login · Register
 *   students : the same, plus Dashboard
 *   admins   : the same, plus Admin
 *
 * Structure follows the campus branding: a dark shield tile, the
 * "Sai University" wordmark with a small-caps tagline, centred links
 * with an underline on the active one, and a solid Register button.
 * ------------------------------------------------------------------
 */

import { tokenStore, authApi } from './api.js';
import { el, toast } from './ui.js';

/** Cached user object from localStorage (id, name, email, role). */
export function currentUser() {
  return tokenStore.getUser();
}

export function isLoggedIn() {
  return Boolean(tokenStore.getToken() && tokenStore.getUser());
}

export function isAdmin() {
  const user = currentUser();
  return Boolean(user && user.role === 'admin');
}

/**
 * Guard a protected page. Redirects to login with a `next` parameter so
 * the user lands back where they wanted to go.
 */
export function requireAuth() {
  if (isLoggedIn()) return currentUser();
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.replace(`/login.html?next=${next}`);
  return null;
}

/** Guard an admin-only page. Non-admins are sent to their dashboard. */
export function requireAdmin() {
  const user = requireAuth();
  if (!user) return null;
  if (user.role !== 'admin') {
    toast('Admin access only.', 'error');
    setTimeout(() => window.location.replace('/dashboard.html'), 800);
    return null;
  }
  return user;
}

/** Verify the stored token is still valid against the API. */
export async function refreshSession() {
  if (!tokenStore.getToken()) return null;
  try {
    const res = await authApi.me();
    tokenStore.saveUser(res.data.user);
    return res.data.user;
  } catch {
    tokenStore.clear();
    return null;
  }
}

export async function logout() {
  try {
    await authApi.logout();
  } catch {
    /* the token may already be invalid - clearing it locally is what matters */
  }
  tokenStore.clear();
  toast('Logged out.', 'success');
  setTimeout(() => window.location.replace('/index.html'), 400);
}

/* ------------------------------------------------------------------ */
/* Header                                                              */
/* ------------------------------------------------------------------ */

/** Inline shield glyph for the brand tile (no external image needed). */
function shieldIcon() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const shield = document.createElementNS(NS, 'path');
  shield.setAttribute('d', 'M12 3.2 19 6v5.2c0 4.2-2.9 8-7 9.1-4.1-1.1-7-4.9-7-9.1V6l7-2.8Z');

  const dot = document.createElementNS(NS, 'circle');
  dot.setAttribute('cx', '12');
  dot.setAttribute('cy', '11');
  dot.setAttribute('r', '1.6');

  const stem = document.createElementNS(NS, 'path');
  stem.setAttribute('d', 'M12 12.7v2.6');

  svg.append(shield, dot, stem);
  return svg;
}

/**
 * Build the site header into <header id="site-header">.
 * @param {string} active - 'home' | 'browse' | 'report-lost' |
 *                          'report-found' | 'dashboard' | 'admin'
 */
export function mountHeader(active = '') {
  const host = document.getElementById('site-header');
  if (!host) return;

  const user = currentUser();

  const link = (href, label, key) =>
    el('a', {
      href,
      className: `nav__link ${active === key ? 'is-active' : ''}`,
      text: label,
      'aria-current': active === key ? 'page' : null,
    });

  const navLinks = [
    link('/index.html', 'Home', 'home'),
    link('/browse.html', 'Browse Items', 'browse'),
    link('/report.html?type=Lost', 'Report Lost', 'report-lost'),
    link('/report.html?type=Found', 'Report Found', 'report-found'),
  ];

  if (user) {
    navLinks.push(link('/dashboard.html', 'Dashboard', 'dashboard'));
    if (user.role === 'admin') navLinks.push(link('/admin.html', 'Admin', 'admin'));
  }

  const actions = user
    ? [
        el('span', { className: 'nav__user' }, [
          el('span', { className: 'nav__avatar', text: user.name.charAt(0).toUpperCase() }),
          el('span', { className: 'nav__name', text: user.name.split(' ')[0] }),
        ]),
        el('button', {
          className: 'btn btn--ghost btn--sm',
          type: 'button',
          text: 'Log out',
          onclick: logout,
        }),
      ]
    : [
        el('a', { className: 'nav__login', href: '/login.html', text: 'Login' }),
        el('a', { className: 'nav__cta', href: '/register.html', text: 'Register' }),
      ];

  const brand = el('a', { className: 'brand', href: '/index.html' }, [
    el('span', { className: 'brand__logo' }, [shieldIcon()]),
    el('span', { className: 'brand__text' }, [
      el('span', { className: 'brand__name', text: 'Sai University' }),
      el('span', { className: 'brand__tag', text: 'Campus Lost & Found' }),
    ]),
  ]);

  const burger = el('button', {
    className: 'nav__burger',
    type: 'button',
    'aria-label': 'Toggle navigation',
    'aria-expanded': 'false',
    text: '☰',
    onclick: (event) => {
      const nav = document.querySelector('.nav');
      const open = nav.classList.toggle('is-open');
      event.currentTarget.setAttribute('aria-expanded', String(open));
    },
  });

  host.replaceChildren(
    el('div', { className: 'header__inner' }, [
      brand,
      burger,
      el('nav', { className: 'nav', 'aria-label': 'Main navigation' }, [
        el('div', { className: 'nav__links' }, navLinks),
        el('div', { className: 'nav__actions' }, actions),
      ]),
    ])
  );
}

/**
 * Fill a <select> with options.
 * @param {HTMLSelectElement} select
 * @param {Array<{value:string,label:string}>} options
 * @param {string} placeholderLabel - adds an "all" option first
 */
export function fillSelect(select, options, placeholderLabel) {
  if (!select) return;
  const previous = select.value;
  select.replaceChildren();

  if (placeholderLabel) {
    select.append(el('option', { value: 'all', text: placeholderLabel }));
  }
  options.forEach((opt) => {
    select.append(el('option', { value: opt.value, text: opt.label }));
  });

  if (previous) select.value = previous;
}
