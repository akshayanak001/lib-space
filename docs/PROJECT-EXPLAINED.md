# LibSpace — The Project, Explained Simply

This document explains the whole project in plain English, so any team member
can understand it and explain it to a teacher, examiner or interviewer.

---

## 1. What is LibSpace?

LibSpace is a **personal library app**. Imagine a notebook where you write down
every book you own or want to read. LibSpace is that notebook, but as a
website:

- You create an account and log in.
- You add books to **your own shelf**.
- For each book you can note the author, genre, whether you **want to read**
  it, are **reading** it, or have **finished** it, give it a star rating, and
  write personal notes.
- You can search and filter your shelf.
- Your shelf is private — other users cannot see your books.

It is like a mini Goodreads, built by us.

## 2. The two halves of the app

Every web app has two halves:

| Half | What it is | In LibSpace |
|---|---|---|
| **Frontend** (what you see) | Pages, buttons, forms in the browser | `public/index.html`, `public/styles.css`, `public/app.js` |
| **Backend** (what you don't see) | A program running on a server that stores data and checks logins | `server.js` + everything in `src/` |

They talk to each other using **HTTP requests**. When you tap "Save book", the
frontend sends a message to the backend saying "please store this book", and
the backend replies "done". These messages follow a style called a **REST API**
— a set of URLs (endpoints) like `POST /api/books` (add a book) and
`GET /api/books` (list my books).

## 3. Architecture (how the pieces fit)

```
┌─────────────────────────────┐        HTTP / JSON        ┌──────────────────────────────┐
│  Browser (phone or laptop)  │  ───────────────────────► │  Express server (Node.js)    │
│                             │                           │                              │
│  public/index.html  (page)  │  ◄─────────────────────── │  src/routes.js   (API)       │
│  public/styles.css  (look)  │        JSON replies       │  src/auth.js     (JWT check) │
│  public/app.js      (logic) │                           │  src/validate.js (checks)    │
└─────────────────────────────┘                           │  src/db.js       (database)  │
                                                          └──────────────┬───────────────┘
                                                                         │
                                                          ┌──────────────▼───────────────┐
                                                          │  SQLite database file        │
                                                          │  users table + books table   │
                                                          └──────────────────────────────┘
```

- **Node.js** lets us write the server in JavaScript (the same language as the
  frontend).
- **Express** is a popular Node.js framework that makes handling web requests
  easy: "when someone visits this URL, run this function."
- **SQLite** is the database. It stores everything in one file. (The original
  plan was MongoDB — see section 8 for why we use SQLite and how to switch.)

## 4. How login security works (the important part)

Three ideas protect user accounts:

### a) Passwords are hashed, never stored directly
When you register with password `secret123`, we do **not** save `secret123`.
We run it through **bcrypt**, a one-way scrambling function, and save only the
scrambled result (the "hash"). Even if someone steals the database, they
cannot read anyone's password. At login, we scramble what you typed and
compare the scrambles.

### b) JWT — a digital ID card
After you log in successfully, the server gives your browser a **JWT**
(JSON Web Token). Think of it as a stamped ID card that says "this is user
number 7" and is signed by the server so it cannot be forged. The browser
shows this ID card with every request, so you don't type your password again
for every click. In LibSpace the token travels in a secure **httpOnly cookie**
(a cookie that JavaScript in the page cannot read, which protects it).

### c) Middleware — the security guard
**Middleware** is code that runs *before* the main function, like a guard at a
door. Our `requireAuth` middleware (`src/auth.js`) checks the JWT on every
book request. No valid token → the request is rejected with "401 Please log
in" and never reaches the book code.

## 5. Data flow: three journeys

### Journey 1 — Register
1. You fill the form and tap **Create account**.
2. Frontend sends `POST /api/auth/register` with your name, email, password.
3. Backend **validates** the input (`src/validate.js`): Is the email shaped
   like an email? Is the password at least 6 characters?
4. Backend checks the email is not already registered.
5. Password is hashed with bcrypt; the user row is saved (`src/db.js`).
6. Backend creates a JWT and sends it back as a cookie.
7. Frontend shows your (empty) library.

### Journey 2 — Login
1. You enter email + password; frontend sends `POST /api/auth/login`.
2. Backend finds the user by email and uses bcrypt to compare passwords.
3. Wrong password → "401 Invalid email or password" (the same message whether
   the email exists or not, so attackers can't probe which emails are real).
4. Correct → fresh JWT cookie, library opens.

### Journey 3 — Add a book
1. You tap **+ Add book**, fill the form, tap **Save book**.
2. Frontend sends `POST /api/books` with the book details. The browser
   automatically attaches your JWT cookie.
3. `requireAuth` middleware verifies the token → knows *which* user you are.
4. Validation checks the book (title required, rating 1–5, status valid…).
5. The book is saved with your `user_id` attached.
6. Frontend reloads the list (`GET /api/books`) and your new book card appears.

**Privacy rule:** every database query for books includes "…AND user_id = you".
So even if someone guesses another book's ID number, the database returns
"not found". Our automated tests prove this.

## 6. How the planned sprints map to the code

Our project plan listed these requirements. Here is where each one lives:

| Planned requirement | Where it is implemented |
|---|---|
| Node.js + Express backend | `server.js`, `src/app.js` |
| Database with User schema | `users` table in `src/db.js` |
| Password hashing with bcrypt | `src/routes.js` (register/login), demo seed in `src/db.js` |
| JWT registration & login APIs | `POST /api/auth/register`, `POST /api/auth/login` in `src/routes.js`; token logic in `src/auth.js` |
| JWT auth middleware protecting book routes | `requireAuth` in `src/auth.js`, applied to all `/api/books` routes |
| Book schema linked to userId | `books` table with `user_id` foreign key in `src/db.js` |
| Book CRUD (add / view / update / delete) | `POST/GET/PUT/DELETE /api/books` in `src/routes.js` |
| Input validation | `src/validate.js` |
| Centralized error handling | `src/errors.js` (one handler formats every error reply) |
| Logout | `POST /api/auth/logout` clears the JWT cookie |
| Frontend UI | `public/` (login, dashboard, book cards, add/edit dialog) |
| Search & filter books | `GET /api/books?search=&status=&genre=&sort=` |
| Testing | `tests/app.test.js` (9 automated tests) |
| Deployment | `render.yaml` (Render free tier) |

## 7. The database tables

**users** — one row per account:
`id`, `name`, `email` (unique), `password_hash`, `created_at`

**books** — one row per book:
`id`, `user_id` (owner), `title`, `author`, `genre`, `status`
(want/reading/finished), `rating` (1–5), `notes`, `cover_color`,
`created_at`, `updated_at`

The `user_id` column is the link between the tables — it is how we know whose
shelf each book belongs to. In MongoDB terms, this is exactly the planned
"Book schema linked to userId".

## 8. Why SQLite instead of MongoDB?

The plan said MongoDB. MongoDB in the cloud (Atlas) needs an account and
credentials, which makes the project hard for anyone to just clone and run.
SQLite needs **zero setup** — Node.js 24 includes it built in — so the app
runs anywhere instantly, including free hosting.

This is a fair engineering trade-off, and we were careful about it: **all**
database code is in one file (`src/db.js`) behind simple functions like
`createBook()` and `listBooks()`. Switching to MongoDB + Mongoose later means
rewriting only that file; routes, auth and the frontend don't change. The
README explains the steps.

## 9. How we know it works — tests

`tests/app.test.js` contains 9 automated tests that start the real server and
act like real users. They check:

- the health endpoint responds,
- the demo account can log in and sees its sample books,
- registration validation and duplicate-email rejection,
- wrong passwords and missing tokens are rejected,
- the full book CRUD cycle with search and filters,
- invalid book data is rejected with clear errors,
- **user B cannot see, edit or delete user A's books**,
- cookie login/logout works,
- unknown URLs return a clean 404 and the homepage loads.

Run them any time with `npm test`. All 9 pass.

## 10. One-paragraph summary (for your report)

> LibSpace is a full-stack personal library web application built with
> Node.js and Express. Users register and log in securely — passwords are
> hashed with bcrypt and sessions are managed with JSON Web Tokens verified
> by authentication middleware. Each user manages their own book collection
> through REST APIs supporting create, read, update and delete operations,
> with reading-status tracking, ratings, search and filtering. Data is stored
> in a relational database with ownership-scoped queries so users can only
> access their own books. The responsive frontend works on mobile and
> desktop, the app is covered by automated tests, and it is deployed to the
> cloud on Render with a demo account for instant evaluation.
