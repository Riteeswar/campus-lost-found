/**
 * public/js/auth-page.js
 * ------------------------------------------------------------------
 * Shared controller for login.html and register.html.
 *
 * Demonstrates:
 *   - client side validation before the request is sent
 *   - async/await with the Fetch API wrapper
 *   - rendering server side field errors next to the right input
 *   - redirecting back to the page the user originally wanted (?next=)
 * ------------------------------------------------------------------
 */

import { authApi, tokenStore } from './api.js';
import { mountHeader, isLoggedIn } from './auth.js';
import { el, toast } from './ui.js';

mountHeader();

const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');

/** Where to go after a successful login/registration. */
function nextUrl(user) {
  const next = new URLSearchParams(window.location.search).get('next');
  if (next && next.startsWith('/')) return next; // only internal paths
  return user.role === 'admin' ? '/admin.html' : '/dashboard.html';
}

function clearErrors(form) {
  form.querySelectorAll('.field__error').forEach((node) => {
    node.textContent = '';
  });
  form.querySelectorAll('[aria-invalid]').forEach((input) => input.removeAttribute('aria-invalid'));
  const alertBox = document.getElementById('form-alert');
  if (alertBox) alertBox.replaceChildren();
}

function showFieldError(form, field, message) {
  const target = form.querySelector(`[data-error-for="${field}"]`);
  if (target) target.textContent = message;
  const input = form.querySelector(`[name="${field}"]`);
  if (input) input.setAttribute('aria-invalid', 'true');
}

function showFormAlert(message, type = 'error') {
  const alertBox = document.getElementById('form-alert');
  if (!alertBox) return;
  alertBox.replaceChildren(
    el('div', { className: `alert alert--${type}` }, [el('div', { text: message })])
  );
}

async function submitHandler(event, mode) {
  event.preventDefault();
  const form = event.currentTarget;
  clearErrors(form);

  const data = Object.fromEntries(new FormData(form).entries());
  const button = document.getElementById('submit-btn');

  /* ---- client side validation ---------------------------------- */
  let hasError = false;

  if (mode === 'register' && (!data.name || data.name.trim().length < 2)) {
    showFieldError(form, 'name', 'Please enter your full name.');
    hasError = true;
  }
  if (!data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    showFieldError(form, 'email', 'Enter a valid email address.');
    hasError = true;
  }
  if (!data.password || data.password.length < 6) {
    showFieldError(form, 'password', 'Password must be at least 6 characters.');
    hasError = true;
  }
  if (mode === 'register' && data.password !== data.confirmPassword) {
    showFieldError(form, 'confirmPassword', 'Passwords do not match.');
    hasError = true;
  }
  if (hasError) return;

  /* ---- send the request ---------------------------------------- */
  button.disabled = true;
  button.textContent = mode === 'login' ? 'Logging in…' : 'Creating account…';

  try {
    const payload =
      mode === 'login'
        ? await authApi.login({ email: data.email, password: data.password })
        : await authApi.register({
            name: data.name,
            email: data.email,
            password: data.password,
            phone: data.phone || undefined,
          });

    tokenStore.save(payload.data.token, payload.data.user);
    toast(mode === 'login' ? 'Logged in successfully.' : 'Account created.', 'success');
    window.location.replace(nextUrl(payload.data.user));
  } catch (error) {
    // Field level errors from express-validator
    if (error.errors && error.errors.length) {
      error.errors.forEach((e) => showFieldError(form, e.field, e.message));
    }
    showFormAlert(error.message || 'Something went wrong. Please try again.');
    button.disabled = false;
    button.textContent = mode === 'login' ? 'Log in' : 'Create account';
  }
}

if (isLoggedIn()) {
  // Already authenticated - no need to show the form
  const user = tokenStore.getUser();
  window.location.replace(user.role === 'admin' ? '/admin.html' : '/dashboard.html');
} else if (loginForm) {
  loginForm.addEventListener('submit', (e) => submitHandler(e, 'login'));
} else if (registerForm) {
  registerForm.addEventListener('submit', (e) => submitHandler(e, 'register'));
}
