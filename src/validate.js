'use strict';
/** Input validation. Each validator returns clean data or throws ApiError(400)
 *  with per-field details the frontend can display. */
const { ApiError } = require('./errors');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STATUSES = ['want', 'reading', 'finished'];
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function fail(details) {
  throw new ApiError(400, 'Please fix the highlighted fields.', details);
}

function validateRegister(body = {}) {
  const details = {};
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (name.length < 2 || name.length > 80) details.name = 'Name must be 2–80 characters.';
  if (!EMAIL_RE.test(email)) details.email = 'Enter a valid email address.';
  if (password.length < 6) details.password = 'Password must be at least 6 characters.';
  if (password.length > 128) details.password = 'Password is too long.';
  if (Object.keys(details).length) fail(details);
  return { name, email, password };
}

function validateLogin(body = {}) {
  const details = {};
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!EMAIL_RE.test(email)) details.email = 'Enter a valid email address.';
  if (!password) details.password = 'Password is required.';
  if (Object.keys(details).length) fail(details);
  return { email, password };
}

function validateBook(body = {}, { partial = false, existing = null } = {}) {
  const details = {};
  const pick = (key, fallback) =>
    body[key] !== undefined ? body[key] : (partial && existing ? existing[key] : fallback);

  const title = String(pick('title', '') || '').trim();
  const author = String(pick('author', '') || '').trim();
  const genre = String(pick('genre', '') || '').trim();
  const notes = String(pick('notes', '') || '').trim();
  const status = String(pick('status', 'want') || 'want');
  const coverColor = String(pick('cover_color', '#3d405b') || '#3d405b');
  let rating = pick('rating', null);
  if (rating === '' || rating === undefined) rating = null;
  if (rating !== null) rating = Number(rating);

  if (!title) details.title = 'Title is required.';
  if (title.length > 200) details.title = 'Title must be 200 characters or fewer.';
  if (author.length > 120) details.author = 'Author must be 120 characters or fewer.';
  if (genre.length > 60) details.genre = 'Genre must be 60 characters or fewer.';
  if (notes.length > 1000) details.notes = 'Notes must be 1000 characters or fewer.';
  if (!STATUSES.includes(status)) details.status = `Status must be one of: ${STATUSES.join(', ')}.`;
  if (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
    details.rating = 'Rating must be a whole number from 1 to 5, or empty.';
  }
  if (!COLOR_RE.test(coverColor)) details.cover_color = 'Cover colour must be a hex value like #3d405b.';
  if (Object.keys(details).length) fail(details);

  return { title, author, genre, status, rating, notes, cover_color: coverColor };
}

function validateListQuery(query = {}) {
  const search = String(query.search || '').trim().slice(0, 100);
  const status = String(query.status || '');
  const genre = String(query.genre || '').trim().slice(0, 60);
  const sort = String(query.sort || 'recent');
  if (status && !STATUSES.includes(status)) {
    throw new ApiError(400, `Status filter must be one of: ${STATUSES.join(', ')}.`);
  }
  if (!['recent', 'title', 'rating'].includes(sort)) {
    throw new ApiError(400, 'Sort must be one of: recent, title, rating.');
  }
  return { search, status, genre, sort };
}

module.exports = { validateRegister, validateLogin, validateBook, validateListQuery, STATUSES };
