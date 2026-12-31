'use strict';
/* LibSpace frontend: a small single-page UI talking to the /api endpoints.
   The JWT lives in an httpOnly cookie set by the server, so this file
   never handles the token directly. */

const $ = (id) => document.getElementById(id);
const STATUS_LABELS = { want: 'Want to read', reading: 'Reading', finished: 'Finished' };
let authMode = 'login';
let editingBookId = null;
let searchTimer = null;

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong. Please try again.');
    err.details = data.details || {};
    err.status = res.status;
    throw err;
  }
  return data;
}

function showFieldErrors(form, details) {
  form.querySelectorAll('[data-error-for]').forEach((el) => {
    el.textContent = details[el.dataset.errorFor] || '';
  });
}

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/* ---------------- Auth ---------------- */

function setAuthMode(mode) {
  authMode = mode;
  $('tab-login').classList.toggle('active', mode === 'login');
  $('tab-register').classList.toggle('active', mode === 'register');
  $('name-field').classList.toggle('hidden', mode === 'login');
  $('auth-submit').innerHTML = mode === 'login'
    ? 'Log in <span aria-hidden="true">→</span>'
    : 'Create account <span aria-hidden="true">→</span>';
  $('auth-password').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $('auth-error').classList.add('hidden');
  showFieldErrors($('auth-form'), {});
}

async function handleAuth(event) {
  event.preventDefault();
  const payload = {
    email: $('auth-email').value,
    password: $('auth-password').value,
  };
  if (authMode === 'register') payload.name = $('auth-name').value;
  try {
    await api(`/api/auth/${authMode}`, { method: 'POST', body: JSON.stringify(payload) });
    await enterLibrary();
  } catch (err) {
    showFieldErrors($('auth-form'), err.details);
    $('auth-error').textContent = err.message;
    $('auth-error').classList.remove('hidden');
  }
}

async function demoLogin() {
  $('auth-email').value = 'demo@libspace.app';
  $('auth-password').value = 'demo1234';
  setAuthMode('login');
  $('auth-form').requestSubmit();
}

function setNav(name) {
  document.querySelectorAll('[data-nav]').forEach((b) =>
    b.classList.toggle('active', b.dataset.nav === name));
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  closeBookDialog();
  // Don't carry one user's search/filter (or typed password) into the next login.
  $('search').value = '';
  $('status-filter').value = '';
  $('sort').value = 'recent';
  $('auth-password').value = '';
  document.querySelectorAll('[data-category]').forEach((c) =>
    c.classList.toggle('active', c.dataset.category === ''));
  setAuthMode('login');
  setNav('home');
  $('library-view').classList.add('hidden');
  $('user-area').classList.add('hidden');
  $('browse-btn').classList.remove('hidden');
  $('auth-view').classList.remove('hidden');
  window.scrollTo({ top: 0 });
}

/* ---------------- Library ---------------- */

async function enterLibrary() {
  const { user } = await api('/api/auth/me');
  $('user-name').textContent = `Hi, ${user.name.split(' ')[0]}`;
  $('user-area').classList.remove('hidden');
  $('browse-btn').classList.add('hidden');
  $('auth-view').classList.add('hidden');
  $('library-view').classList.remove('hidden');
  setNav('mybooks');
  await loadBooks();
}

function renderStats(stats) {
  $('stats').innerHTML = [
    [stats.total, 'Books on your shelf'],
    [stats.want, 'Want to read'],
    [stats.reading, 'Reading now'],
    [stats.finished, 'Finished'],
  ].map(([n, label]) => `<div class="stat"><b>${n}</b><span>${label}</span></div>`).join('');
}

function stars(rating) {
  if (!rating) return '<div class="stars stars-empty" aria-label="Not rated yet">☆☆☆☆☆</div>';
  return `<div class="stars" aria-label="Rated ${rating} of 5">${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}</div>`;
}

function renderBooks(books) {
  const filtering = $('search').value.trim() !== '' || $('status-filter').value !== '';
  $('empty-title').textContent = filtering ? 'No books match that search.' : 'No books here yet.';
  $('empty-hint').textContent = filtering
    ? 'Try a different search, or clear the filter above.'
    : 'Tap “+ Add book” to start your shelf.';
  $('empty-state').classList.toggle('hidden', books.length > 0);
  $('book-grid').innerHTML = books.map((book) => `
    <article class="book">
      <div class="book-cover" style="background:linear-gradient(150deg, ${escapeHtml(book.cover_color)}, #14161f 130%)">
        <h3>${escapeHtml(book.title)}</h3>
        ${book.author ? `<p>by ${escapeHtml(book.author)}</p>` : ''}
      </div>
      <div class="book-body">
        <div class="badges">
          <span class="badge ${escapeHtml(book.status)}">${STATUS_LABELS[book.status] || book.status}</span>
          ${book.genre ? `<span class="badge">${escapeHtml(book.genre)}</span>` : ''}
        </div>
        ${stars(book.rating)}
        ${book.notes ? `<p class="notes">${escapeHtml(book.notes)}</p>` : '<p class="notes"></p>'}
        <div class="book-actions">
          <button class="btn btn-ghost" data-edit="${book.id}" type="button">Edit</button>
          <button class="btn btn-danger" data-delete="${book.id}" type="button">Delete</button>
        </div>
      </div>
    </article>`).join('');

  $('book-grid').querySelectorAll('[data-edit]').forEach((btn) =>
    btn.addEventListener('click', () => openBookDialog(books.find((b) => b.id === Number(btn.dataset.edit)))));
  $('book-grid').querySelectorAll('[data-delete]').forEach((btn) =>
    btn.addEventListener('click', () => deleteBook(Number(btn.dataset.delete),
      books.find((b) => b.id === Number(btn.dataset.delete)))));
}

function syncStatusChips() {
  document.querySelectorAll('[data-status-chip]').forEach((chip) =>
    chip.classList.toggle('active', chip.dataset.statusChip === $('status-filter').value));
}

async function loadBooks() {
  syncStatusChips();
  const params = new URLSearchParams({
    search: $('search').value.trim(),
    status: $('status-filter').value,
    sort: $('sort').value,
  });
  try {
    const { books, stats } = await api(`/api/books?${params}`);
    renderStats(stats);
    renderBooks(books);
    $('library-error').classList.add('hidden');
  } catch (err) {
    if (err.status === 401) return logout();
    $('library-error').textContent = err.message;
    $('library-error').classList.remove('hidden');
  }
}

async function deleteBook(id, book) {
  if (!window.confirm(`Delete “${book ? book.title : 'this book'}” from your shelf?`)) return;
  try {
    await api(`/api/books/${id}`, { method: 'DELETE' });
    await loadBooks();
  } catch (err) {
    $('library-error').textContent = err.message;
    $('library-error').classList.remove('hidden');
  }
}

/* ---------------- Add / edit dialog ---------------- */

function openBookDialog(book = null) {
  editingBookId = book ? book.id : null;
  $('dialog-title').textContent = book ? 'Edit book' : 'Add a book';
  $('book-title').value = book?.title || '';
  $('book-author').value = book?.author || '';
  $('book-genre').value = book?.genre || '';
  $('book-status').value = book?.status || 'want';
  $('book-rating').value = book?.rating || '';
  $('book-color').value = book?.cover_color || '#7c3aed';
  $('book-notes').value = book?.notes || '';
  $('book-error').classList.add('hidden');
  showFieldErrors($('book-form'), {});
  $('book-dialog-backdrop').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  $('book-title').focus();
}

function closeBookDialog() {
  $('book-dialog-backdrop').classList.add('hidden');
  document.body.style.overflow = '';
  editingBookId = null;
}

async function saveBook(event) {
  event.preventDefault();
  const payload = {
    title: $('book-title').value,
    author: $('book-author').value,
    genre: $('book-genre').value,
    status: $('book-status').value,
    rating: $('book-rating').value === '' ? null : Number($('book-rating').value),
    cover_color: $('book-color').value,
    notes: $('book-notes').value,
  };
  try {
    if (editingBookId) {
      await api(`/api/books/${editingBookId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await api('/api/books', { method: 'POST', body: JSON.stringify(payload) });
    }
    closeBookDialog();
    await loadBooks();
  } catch (err) {
    showFieldErrors($('book-form'), err.details);
    $('book-error').textContent = err.message;
    $('book-error').classList.remove('hidden');
  }
}

/* ---------------- Wire up ---------------- */

$('tab-login').addEventListener('click', () => setAuthMode('login'));
$('tab-register').addEventListener('click', () => setAuthMode('register'));
$('auth-form').addEventListener('submit', handleAuth);
$('demo-btn').addEventListener('click', demoLogin);
$('logout-btn').addEventListener('click', logout);
$('add-book-btn').addEventListener('click', () => openBookDialog());
$('book-cancel').addEventListener('click', closeBookDialog);
$('book-form').addEventListener('submit', saveBook);
$('book-dialog-backdrop').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeBookDialog();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('book-dialog-backdrop').classList.contains('hidden')) closeBookDialog();
});
$('status-filter').addEventListener('change', loadBooks);
$('sort').addEventListener('change', loadBooks);
$('search').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadBooks, 250);
});

/* ---------------- Premium UI wiring (nav / chips) ---------------- */

function scrollToLibrary() {
  const target = $('library-view').classList.contains('hidden') ? $('popular') : $('library-view');
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('browse-btn').addEventListener('click', scrollToLibrary);
$('view-all-btn').addEventListener('click', demoLogin);
document.querySelectorAll('[data-demo-open]').forEach((btn) =>
  btn.addEventListener('click', demoLogin));
$('brand-link').addEventListener('click', (e) => {
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
document.querySelectorAll('[data-nav]').forEach((btn) =>
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-nav]').forEach((b) => b.classList.toggle('active', b === btn));
    if (btn.dataset.nav === 'home' || btn.dataset.nav === 'about') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      scrollToLibrary();
    }
  }));
document.querySelectorAll('[data-category]').forEach((chip) =>
  chip.addEventListener('click', () => {
    document.querySelectorAll('[data-category]').forEach((c) => c.classList.toggle('active', c === chip));
    $('search').value = chip.dataset.category;
    if (!$('library-view').classList.contains('hidden')) loadBooks();
    else if (chip.dataset.category) demoLogin();
  }));
document.querySelectorAll('[data-status-chip]').forEach((chip) =>
  chip.addEventListener('click', () => {
    $('status-filter').value = chip.dataset.statusChip;
    loadBooks();
  }));

// If a session cookie already exists, go straight to the library.
enterLibrary().catch(() => {
  $('auth-view').classList.remove('hidden');
});
