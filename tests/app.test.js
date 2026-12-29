'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

let server;
let base;

before(async () => {
  const app = createApp({ dbPath: ':memory:', seedDemoAccount: true });
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

async function call(path, { method = 'GET', body, token, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})), headers: res.headers };
}

async function registerUser(email) {
  const res = await call('/api/auth/register', {
    method: 'POST',
    body: { name: 'Test Reader', email, password: 'secret123' },
  });
  assert.equal(res.status, 201);
  return res.data;
}

test('health endpoint responds ok', async () => {
  const res = await call('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.status, 'ok');
});

test('demo account is seeded and can log in with sample books', async () => {
  const login = await call('/api/auth/login', {
    method: 'POST',
    body: { email: 'demo@libspace.app', password: 'demo1234' },
  });
  assert.equal(login.status, 200);
  assert.ok(login.data.token);
  assert.match(login.headers.get('set-cookie') || '', /libspace_token=/);
  const books = await call('/api/books', { token: login.data.token });
  assert.equal(books.status, 200);
  assert.ok(books.data.books.length >= 5);
  assert.equal(books.data.stats.total, books.data.books.length);
});

test('register validates input and rejects duplicate emails', async () => {
  const bad = await call('/api/auth/register', {
    method: 'POST',
    body: { name: 'A', email: 'not-an-email', password: '123' },
  });
  assert.equal(bad.status, 400);
  assert.ok(bad.data.details.email);
  assert.ok(bad.data.details.password);

  await registerUser('dup@example.com');
  const dup = await call('/api/auth/register', {
    method: 'POST',
    body: { name: 'Other Person', email: 'DUP@example.com', password: 'secret123' },
  });
  assert.equal(dup.status, 409);
});

test('login rejects wrong password; protected routes need a token', async () => {
  const wrong = await call('/api/auth/login', {
    method: 'POST',
    body: { email: 'demo@libspace.app', password: 'wrong-password' },
  });
  assert.equal(wrong.status, 401);

  const noToken = await call('/api/books');
  assert.equal(noToken.status, 401);

  const badToken = await call('/api/books', { token: 'not-a-real-token' });
  assert.equal(badToken.status, 401);
});

test('book CRUD happy path with search and status filter', async () => {
  const { token } = await registerUser('crud@example.com');

  const created = await call('/api/books', {
    method: 'POST', token,
    body: { title: 'Dune', author: 'Frank Herbert', genre: 'Sci-fi', status: 'reading', rating: 5 },
  });
  assert.equal(created.status, 201);
  const id = created.data.book.id;
  assert.equal(created.data.book.title, 'Dune');

  await call('/api/books', {
    method: 'POST', token,
    body: { title: 'The Hobbit', author: 'J.R.R. Tolkien', genre: 'Fantasy', status: 'want' },
  });

  const all = await call('/api/books', { token });
  assert.equal(all.data.books.length, 2);
  assert.equal(all.data.stats.reading, 1);
  assert.equal(all.data.stats.want, 1);

  const search = await call('/api/books?search=herbert', { token });
  assert.equal(search.data.books.length, 1);
  assert.equal(search.data.books[0].title, 'Dune');

  const filtered = await call('/api/books?status=want', { token });
  assert.equal(filtered.data.books.length, 1);
  assert.equal(filtered.data.books[0].title, 'The Hobbit');

  const updated = await call(`/api/books/${id}`, {
    method: 'PUT', token, body: { status: 'finished', rating: 4 },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.book.status, 'finished');
  assert.equal(updated.data.book.title, 'Dune'); // untouched fields preserved

  const deleted = await call(`/api/books/${id}`, { method: 'DELETE', token });
  assert.equal(deleted.status, 200);
  const gone = await call(`/api/books/${id}`, { token });
  assert.equal(gone.status, 404);
});

test('book validation rejects bad status, rating and missing title', async () => {
  const { token } = await registerUser('validate@example.com');
  const res = await call('/api/books', {
    method: 'POST', token,
    body: { title: '', status: 'lost', rating: 9 },
  });
  assert.equal(res.status, 400);
  assert.ok(res.data.details.title);
  assert.ok(res.data.details.status);
  assert.ok(res.data.details.rating);

  const badFilter = await call('/api/books?status=lost', { token });
  assert.equal(badFilter.status, 400);
});

test('ownership isolation: user B cannot see, edit or delete user A books', async () => {
  const a = await registerUser('owner-a@example.com');
  const b = await registerUser('owner-b@example.com');
  const created = await call('/api/books', {
    method: 'POST', token: a.token, body: { title: 'Private Diary', status: 'reading' },
  });
  const id = created.data.book.id;

  const bList = await call('/api/books', { token: b.token });
  assert.equal(bList.data.books.length, 0);

  assert.equal((await call(`/api/books/${id}`, { token: b.token })).status, 404);
  assert.equal((await call(`/api/books/${id}`, {
    method: 'PUT', token: b.token, body: { title: 'Hijacked' },
  })).status, 404);
  assert.equal((await call(`/api/books/${id}`, {
    method: 'DELETE', token: b.token,
  })).status, 404);

  const stillThere = await call(`/api/books/${id}`, { token: a.token });
  assert.equal(stillThere.status, 200);
  assert.equal(stillThere.data.book.title, 'Private Diary');
});

test('cookie session works and logout clears it', async () => {
  const login = await call('/api/auth/login', {
    method: 'POST',
    body: { email: 'demo@libspace.app', password: 'demo1234' },
  });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  assert.ok(cookie.startsWith('libspace_token='));

  const me = await call('/api/auth/me', { cookie });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.email, 'demo@libspace.app');

  const logout = await call('/api/auth/logout', { method: 'POST', cookie });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('set-cookie') || '', /libspace_token=;/);
});

test('unknown API routes return JSON 404 and homepage is served', async () => {
  const missing = await call('/api/nope');
  assert.equal(missing.status, 404);
  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /LibSpace/);
});
