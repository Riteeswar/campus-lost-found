/**
 * public/js/auth.js
 * ------------------------------------------------------------------
 * Session helpers plus the shared page header.
 *
 * The header is built here (not in each HTML file) so the navigation
 * always reflects the real login state: guests see Login/Register,
 * students see Dashboard/Report, admins additionally see Admin.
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
    /* the token may already be invalid - the local clear below is what matters */
  }
  tokenStore.clear();
  toast('Logged out.', 'success');
  setTimeout(() => window.location.replace('/index.html'), 400);
}

/* ------------------------------------------------------------------ */
/* Shared header                                                       */
/* ------------------------------------------------------------------ */

/**
 * Build the site header into <header id="site-header">.
 * @param {string} active - 'home' | 'report' | 'dashboard' | 'admin'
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
    });

  const navLinks = [link('/index.html', 'Browse', 'home')];
  if (user) {
    navLinks.push(link('/report.html', 'Report item', 'report'));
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
        el('a', { className: 'btn btn--ghost btn--sm', href: '/login.html', text: 'Log in' }),
        el('a', { className: 'btn btn--primary btn--sm', href: '/register.html', text: 'Sign up' }),
      ];

  const brand = el('a', { className: 'brand', href: '/index.html' }, [
    el('span', { className: 'brand__mark', text: 'LF' }),
    el('span', { className: 'brand__text' }, [
      el('strong', { text: 'Campus Lost & Found' }),
      el('small', { text: 'Sai University' }),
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
