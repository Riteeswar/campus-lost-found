/**
 * public/js/report.js
 * ------------------------------------------------------------------
 * Create / edit a report.
 *
 * CUSTOM FEATURE (duplicate alert):
 *   While the user types the item name, the page quietly asks
 *   GET /api/items/duplicates for similar recent listings in the same
 *   category and location. Matches are shown in a NON-BLOCKING panel
 *   above the submit button - the user can still post if the item is
 *   genuinely different. The server repeats the check on POST and
 *   returns `possibleDuplicates` in the response as well.
 * ------------------------------------------------------------------
 */

import { itemsApi } from './api.js';
import { mountHeader, requireAuth, currentUser } from './auth.js';
import { el, badge, formatDate, toast, confirmAction } from './ui.js';

const user = requireAuth();

// The header has two entry points (/report.html?type=Lost and ?type=Found),
// so the active nav link depends on which one the student used.
const requestedType = new URLSearchParams(window.location.search).get('type');
const initialType = requestedType === 'Found' ? 'Found' : 'Lost';
mountHeader(initialType === 'Found' ? 'report-found' : 'report-lost');

const form = document.getElementById('report-form');
const dom = {
  typeChips: document.getElementById('type-chips'),
  typeInput: document.getElementById('type'),
  title: document.getElementById('title'),
  category: document.getElementById('category'),
  location: document.getElementById('location'),
  locationList: document.getElementById('location-options'),
  date: document.getElementById('date'),
  description: document.getElementById('description'),
  descCount: document.getElementById('desc-count'),
  image: document.getElementById('image'),
  preview: document.getElementById('image-preview'),
  dupPanel: document.getElementById('duplicate-panel'),
  alertBox: document.getElementById('form-alert'),
  submitBtn: document.getElementById('submit-btn'),
  cancelBtn: document.getElementById('cancel-btn'),
  deleteBtn: document.getElementById('delete-btn'),
  pageTitle: document.getElementById('page-title'),
  pageSubtitle: document.getElementById('page-subtitle'),
};

const editId = new URLSearchParams(window.location.search).get('id');
const isEdit = Boolean(editId);

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function showFieldError(field, message) {
  const target = form.querySelector(`[data-error-for="${field}"]`);
  if (target) target.textContent = message;
  const input = form.querySelector(`[name="${field}"]`);
  if (input) input.setAttribute('aria-invalid', 'true');
}

function clearErrors() {
  form.querySelectorAll('.field__error').forEach((n) => {
    n.textContent = '';
  });
  form.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
  dom.alertBox.replaceChildren();
}

function showAlert(message, type = 'error') {
  dom.alertBox.replaceChildren(
    el('div', { className: `alert alert--${type}` }, [el('div', { text: message })])
  );
}

/* ------------------------------------------------------------------ */
/* Reference data                                                      */
/* ------------------------------------------------------------------ */

async function loadMeta() {
  try {
    const res = await itemsApi.meta();
    const { categories, locations } = res.data;

    dom.category.append(
      ...categories.map((c) => el('option', { value: c, text: c }))
    );
    dom.locationList.append(
      ...locations.map((l) => el('option', { value: l.name }))
    );
  } catch {
    toast('Could not load categories. Refresh the page.', 'error');
  }
}

/* ------------------------------------------------------------------ */
/* Duplicate alert (custom feature)                                    */
/* ------------------------------------------------------------------ */

let dupTimer = null;
let lastDupKey = '';

function renderDuplicates(matches) {
  if (!matches || matches.length === 0) {
    dom.dupPanel.replaceChildren();
    return;
  }

  const items = matches.map((m) =>
    el('div', { className: 'dup-item' }, [
      el('div', { className: 'stack--sm' }, [
        el('a', { href: `/item.html?id=${m._id}`, text: m.title }),
        el('span', {
          className: 'small muted',
          text: `${m.type} · ${m.category} · ${m.location} · ${formatDate(m.date)}`,
        }),
      ]),
      badge(m.type, m.type),
    ])
  );

  dom.dupPanel.replaceChildren(
    el('div', { className: 'alert alert--warn' }, [
      el('div', {}, [
        el('div', {
          className: 'alert__title',
          text: `${matches.length} similar listing${matches.length > 1 ? 's' : ''} already on the portal`,
        }),
        el('div', {
          className: 'small',
          text:
            'Check these first — the item may already be reported. You can still submit your report.',
        }),
        el('div', { className: 'dup-list' }, items),
      ]),
    ])
  );
}

async function checkDuplicates() {
  const title = dom.title.value.trim();
  const category = dom.category.value;
  const location = dom.location.value.trim();
  const type = dom.typeInput.value;

  if (title.length < 3 || !category) {
    dom.dupPanel.replaceChildren();
    return;
  }

  // Avoid identical repeat requests
  const key = [title.toLowerCase(), category, location.toLowerCase(), type].join('|');
  if (key === lastDupKey) return;
  lastDupKey = key;

  try {
    const res = await itemsApi.duplicates({ title, category, location, type });
    const matches = (res.data || []).filter((m) => m._id !== editId);
    renderDuplicates(matches);
  } catch {
    dom.dupPanel.replaceChildren(); // the hint is optional - never block on it
  }
}

function scheduleDuplicateCheck() {
  clearTimeout(dupTimer);
  dupTimer = setTimeout(checkDuplicates, 600);
}

[dom.title, dom.category, dom.location].forEach((input) => {
  input.addEventListener('input', scheduleDuplicateCheck);
  input.addEventListener('change', scheduleDuplicateCheck);
});

/* ------------------------------------------------------------------ */
/* Form behaviour                                                      */
/* ------------------------------------------------------------------ */

dom.typeChips.addEventListener('click', (event) => {
  const chip = event.target.closest('.chip');
  if (!chip) return;
  dom.typeChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-active'));
  chip.classList.add('is-active');
  dom.typeInput.value = chip.dataset.type;
  scheduleDuplicateCheck();
});

// Pre-select Lost or Found from ?type= (used by the two nav links)
dom.typeInput.value = initialType;
dom.typeChips.querySelectorAll('.chip').forEach((chip) =>
  chip.classList.toggle('is-active', chip.dataset.type === initialType)
);

dom.description.addEventListener('input', () => {
  dom.descCount.textContent = String(dom.description.value.length);
});

dom.image.addEventListener('change', () => {
  const file = dom.image.files[0];
  if (!file) {
    dom.preview.classList.remove('is-visible');
    dom.preview.removeAttribute('src');
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    showFieldError('image', 'Image must be smaller than 2 MB.');
    dom.image.value = '';
    return;
  }
  dom.preview.src = URL.createObjectURL(file);
  dom.preview.classList.add('is-visible');
});

dom.cancelBtn.addEventListener('click', () => {
  window.location.href = isEdit ? `/item.html?id=${editId}` : '/index.html';
});

// Never allow a future date in the picker
const today = new Date().toISOString().split('T')[0];
dom.date.setAttribute('max', today);
dom.date.value = today;

/* ------------------------------------------------------------------ */
/* Edit mode                                                           */
/* ------------------------------------------------------------------ */

async function loadExistingItem() {
  try {
    const payload = await itemsApi.get(editId);
    const item = payload.data.item;
    const canManage = payload.data.canManage;

    const ownerId = item.reportedBy?._id || item.reportedBy;
    const isOwner = ownerId === user.id || ownerId === user._id;
    if (!isOwner && !canManage) {
      toast('You can only edit your own reports.', 'error');
      setTimeout(() => window.location.replace('/dashboard.html'), 900);
      return;
    }

    dom.pageTitle.textContent = 'Edit your report';
    dom.pageSubtitle.textContent = 'Update the details below. Changes are visible immediately.';
    dom.submitBtn.textContent = 'Save changes';
    dom.deleteBtn.hidden = false;

    dom.title.value = item.title;
    dom.category.value = item.category;
    dom.location.value = item.location;
    dom.description.value = item.description;
    dom.descCount.textContent = String(item.description.length);
    dom.date.value = new Date(item.date).toISOString().split('T')[0];
    dom.typeInput.value = item.type;
    dom.typeChips.querySelectorAll('.chip').forEach((c) =>
      c.classList.toggle('is-active', c.dataset.type === item.type)
    );

    if (item.imageUrl) {
      dom.preview.src = item.imageUrl;
      dom.preview.classList.add('is-visible');
    }
  } catch (error) {
    toast(error.message || 'Could not load that report.', 'error');
    setTimeout(() => window.location.replace('/dashboard.html'), 1200);
  }
}

/* ------------------------------------------------------------------ */
/* Submit                                                              */
/* ------------------------------------------------------------------ */

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearErrors();

  const title = dom.title.value.trim();
  const description = dom.description.value.trim();
  const category = dom.category.value;
  const location = dom.location.value.trim();
  const date = dom.date.value;
  const type = dom.typeInput.value;

  /* ---- client side validation ---------------------------------- */
  let invalid = false;
  if (title.length < 3) {
    showFieldError('title', 'Item name must be at least 3 characters.');
    invalid = true;
  }
  if (!category) {
    showFieldError('category', 'Please choose a category.');
    invalid = true;
  }
  if (location.length < 2) {
    showFieldError('location', 'Please enter the campus location.');
    invalid = true;
  }
  if (!date) {
    showFieldError('date', 'Please choose the date.');
    invalid = true;
  }
  if (description.length < 10) {
    showFieldError('description', 'Description must be at least 10 characters.');
    invalid = true;
  }
  if (invalid) {
    showAlert('Please fix the highlighted fields.');
    return;
  }

  /* ---- send ---------------------------------------------------- */
  const data = new FormData();
  data.append('title', title);
  data.append('description', description);
  data.append('category', category);
  data.append('location', location);
  data.append('date', date);
  data.append('type', type);
  if (dom.image.files[0]) data.append('image', dom.image.files[0]);

  dom.submitBtn.disabled = true;
  dom.submitBtn.textContent = isEdit ? 'Saving…' : 'Submitting…';

  try {
    if (isEdit) {
      await itemsApi.update(editId, data);
      toast('Report updated.', 'success');
      window.location.href = `/item.html?id=${editId}`;
    } else {
      const res = await itemsApi.create(data);
      const dups = res.possibleDuplicates || [];
      toast('Report submitted successfully.', 'success');
      if (dups.length > 0) {
        // Non-blocking: tell the user, then continue to their report
        toast(`${dups.length} similar item(s) exist — check them on the home page.`, 'info', 6000);
      }
      window.location.href = `/item.html?id=${res.data._id}`;
    }
  } catch (error) {
    if (error.errors && error.errors.length) {
      error.errors.forEach((e) => showFieldError(e.field, e.message));
    }
    showAlert(error.message || 'Could not save the report.');
    dom.submitBtn.disabled = false;
    dom.submitBtn.textContent = isEdit ? 'Save changes' : 'Submit report';
  }
});

/* ------------------------------------------------------------------ */
/* Delete (edit mode only)                                             */
/* ------------------------------------------------------------------ */

dom.deleteBtn.addEventListener('click', async () => {
  if (!confirmAction('Delete this report permanently? Its claims will also be removed.')) return;
  try {
    await itemsApi.remove(editId);
    toast('Report deleted.', 'success');
    window.location.href = '/dashboard.html';
  } catch (error) {
    toast(error.message, 'error');
  }
});

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

loadMeta().then(() => {
  if (isEdit) loadExistingItem();
});
