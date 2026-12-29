'use strict';
/**
 * Database layer.
 *
 * The original LibSpace plan used MongoDB + Mongoose. MongoDB Atlas needs
 * account credentials, so this build ships with Node's built-in SQLite
 * (node:sqlite, Node >= 22.5) — zero setup, works on any free-tier host.
 * All SQL lives in this file, so swapping in MongoDB later means rewriting
 * only these functions (see README "Switching to MongoDB").
 */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');

const DEMO_EMAIL = 'demo@libspace.app';
const DEMO_PASSWORD = 'demo1234';

const SAMPLE_BOOKS = [
  { title: 'The Alchemist', author: 'Paulo Coelho', genre: 'Fiction', status: 'finished', rating: 5, cover_color: '#e07a5f', notes: 'A short, warm fable about following your dream.' },
  { title: 'Atomic Habits', author: 'James Clear', genre: 'Self-help', status: 'reading', rating: 4, cover_color: '#3d405b', notes: 'Tiny changes, remarkable results. Chapter 6 done.' },
  { title: 'Ponniyin Selvan', author: 'Kalki Krishnamurthy', genre: 'Historical fiction', status: 'want', rating: null, cover_color: '#81b29a', notes: 'The great Tamil historical epic — start this year.' },
  { title: 'Sapiens', author: 'Yuval Noah Harari', genre: 'Non-fiction', status: 'want', rating: null, cover_color: '#f2cc8f', notes: 'A brief history of humankind.' },
  { title: 'The Midnight Library', author: 'Matt Haig', genre: 'Fiction', status: 'finished', rating: 4, cover_color: '#6d6875', notes: 'Between life and death there is a library.' },
  { title: 'Deep Work', author: 'Cal Newport', genre: 'Productivity', status: 'reading', rating: null, cover_color: '#2a9d8f', notes: 'Rules for focused success in a distracted world.' },
];

function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'want'
        CHECK (status IN ('want', 'reading', 'finished')),
      rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
      notes TEXT NOT NULL DEFAULT '',
      cover_color TEXT NOT NULL DEFAULT '#3d405b',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_books_user ON books(user_id);
  `);
  return db;
}

function createStore(db) {
  const stmts = {
    insertUser: db.prepare(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)'),
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    userById: db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?'),
    insertBook: db.prepare(`INSERT INTO books
      (user_id, title, author, genre, status, rating, notes, cover_color)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`),
    bookById: db.prepare('SELECT * FROM books WHERE id = ? AND user_id = ?'),
    updateBook: db.prepare(`UPDATE books SET title = ?, author = ?, genre = ?,
      status = ?, rating = ?, notes = ?, cover_color = ?,
      updated_at = datetime('now') WHERE id = ? AND user_id = ?`),
    deleteBook: db.prepare('DELETE FROM books WHERE id = ? AND user_id = ?'),
  };

  return {
    createUser(name, email, passwordHash) {
      const info = stmts.insertUser.run(name, email, passwordHash);
      return stmts.userById.get(Number(info.lastInsertRowid));
    },
    findUserByEmail(email) {
      return stmts.userByEmail.get(email) || null;
    },
    findUserById(id) {
      return stmts.userById.get(id) || null;
    },
    createBook(userId, book) {
      const info = stmts.insertBook.run(userId, book.title, book.author,
        book.genre, book.status, book.rating, book.notes, book.cover_color);
      return stmts.bookById.get(Number(info.lastInsertRowid), userId);
    },
    getBook(userId, bookId) {
      return stmts.bookById.get(bookId, userId) || null;
    },
    listBooks(userId, { search = '', status = '', genre = '', sort = 'recent' } = {}) {
      const clauses = ['user_id = ?'];
      const params = [userId];
      if (search) {
        clauses.push('(title LIKE ? OR author LIKE ? OR genre LIKE ?)');
        const like = `%${search}%`;
        params.push(like, like, like);
      }
      if (status) { clauses.push('status = ?'); params.push(status); }
      if (genre) { clauses.push('genre = ? COLLATE NOCASE'); params.push(genre); }
      const order = {
        recent: 'created_at DESC, id DESC',
        title: 'title COLLATE NOCASE ASC',
        rating: 'rating IS NULL, rating DESC, title COLLATE NOCASE ASC',
      }[sort] || 'created_at DESC, id DESC';
      return db.prepare(
        `SELECT * FROM books WHERE ${clauses.join(' AND ')} ORDER BY ${order}`
      ).all(...params);
    },
    updateBook(userId, bookId, book) {
      const info = stmts.updateBook.run(book.title, book.author, book.genre,
        book.status, book.rating, book.notes, book.cover_color, bookId, userId);
      if (info.changes === 0) return null;
      return stmts.bookById.get(bookId, userId);
    },
    deleteBook(userId, bookId) {
      return stmts.deleteBook.run(bookId, userId).changes > 0;
    },
    stats(userId) {
      const rows = db.prepare(
        'SELECT status, COUNT(*) AS n FROM books WHERE user_id = ? GROUP BY status'
      ).all(userId);
      const out = { total: 0, want: 0, reading: 0, finished: 0 };
      for (const row of rows) { out[row.status] = row.n; out.total += row.n; }
      return out;
    },
  };
}

/** Create the demo account with sample books if it does not exist yet. */
function seedDemo(store) {
  if (store.findUserByEmail(DEMO_EMAIL)) return false;
  const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  const user = store.createUser('Demo Reader', DEMO_EMAIL, hash);
  for (const book of SAMPLE_BOOKS) store.createBook(user.id, book);
  return true;
}

module.exports = { openDatabase, createStore, seedDemo, DEMO_EMAIL, DEMO_PASSWORD };
