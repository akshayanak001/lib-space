'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const { ApiError, asyncHandler } = require('./errors');
const { validateRegister, validateLogin, validateBook, validateListQuery } = require('./validate');
const { issueToken, setAuthCookie, clearAuthCookie, requireAuth } = require('./auth');

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function parseBookId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(404, 'Book not found.');
  return id;
}

function createRouter(store) {
  const router = express.Router();

  // ---- Health (used by Render; must stay fast and dependency-free) ----
  router.get('/health', (req, res) => res.json({ status: 'ok', app: 'libspace' }));

  // ---- Auth ----
  router.post('/auth/register', asyncHandler(async (req, res) => {
    const { name, email, password } = validateRegister(req.body);
    if (store.findUserByEmail(email)) {
      throw new ApiError(409, 'An account with this email already exists. Try logging in.');
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = store.createUser(name, email, passwordHash);
    const token = issueToken(user);
    setAuthCookie(res, token);
    res.status(201).json({ user: publicUser(user), token });
  }));

  router.post('/auth/login', asyncHandler(async (req, res) => {
    const { email, password } = validateLogin(req.body);
    const user = store.findUserByEmail(email);
    // Same message either way so emails cannot be probed.
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      throw new ApiError(401, 'Invalid email or password.');
    }
    const token = issueToken(user);
    setAuthCookie(res, token);
    res.json({ user: publicUser(user), token });
  }));

  router.post('/auth/logout', (req, res) => {
    clearAuthCookie(res);
    res.json({ message: 'Logged out.' });
  });

  router.get('/auth/me', requireAuth, (req, res) => {
    const user = store.findUserById(req.user.id);
    if (!user) throw new ApiError(401, 'Please log in to continue.');
    res.json({ user: publicUser(user), stats: store.stats(req.user.id) });
  });

  // ---- Books (all routes require auth; every query is scoped to the user) ----
  router.get('/books', requireAuth, (req, res) => {
    const filters = validateListQuery(req.query);
    res.json({ books: store.listBooks(req.user.id, filters), stats: store.stats(req.user.id) });
  });

  router.post('/books', requireAuth, (req, res) => {
    const book = validateBook(req.body);
    res.status(201).json({ book: store.createBook(req.user.id, book) });
  });

  router.get('/books/:id', requireAuth, (req, res) => {
    const book = store.getBook(req.user.id, parseBookId(req.params.id));
    if (!book) throw new ApiError(404, 'Book not found.');
    res.json({ book });
  });

  router.put('/books/:id', requireAuth, (req, res) => {
    const id = parseBookId(req.params.id);
    const existing = store.getBook(req.user.id, id);
    if (!existing) throw new ApiError(404, 'Book not found.');
    const book = validateBook(req.body, { partial: true, existing });
    res.json({ book: store.updateBook(req.user.id, id, book) });
  });

  router.delete('/books/:id', requireAuth, (req, res) => {
    const id = parseBookId(req.params.id);
    if (!store.deleteBook(req.user.id, id)) throw new ApiError(404, 'Book not found.');
    res.json({ message: 'Book deleted.' });
  });

  return router;
}

module.exports = { createRouter };
