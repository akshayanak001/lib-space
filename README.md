# 📚 LibSpace — Personal Library & Book Management App

LibSpace is a full-stack web app where each user keeps their own personal
library: books they **want to read**, are **reading**, and have **finished** —
with ratings, genres, notes and search. It was built as a **Naan Mudhalvan**
(Tamil Nadu government skill programme) team project and reworked into a
complete, working, deployable application.

> **New to the project?** Read [docs/PROJECT-EXPLAINED.md](docs/PROJECT-EXPLAINED.md)
> for a plain-English walkthrough, and [docs/VIVA-QUESTIONS.md](docs/VIVA-QUESTIONS.md)
> for viva/interview preparation.

## ✨ Features

- **Accounts** — register and log in with email + password
- **Secure passwords** — hashed with bcrypt, never stored in plain text
- **JWT authentication** — token issued on login, sent as an httpOnly cookie
  (also accepted as `Authorization: Bearer <token>` for API clients)
- **Protected routes** — auth middleware guards every book endpoint
- **Per-user library** — every book belongs to a user; nobody can see, edit
  or delete another user's books (ownership isolation, covered by tests)
- **Book CRUD** — add, view, edit and delete books
- **Reading status** — Want to read / Reading / Finished, with a stats dashboard
- **Search, filter, sort** — by title/author/genre, status, and rating
- **Ratings & notes** — 1–5 stars, personal notes, and a cover colour per book
- **Validation + centralized error handling** — friendly per-field error messages
- **Mobile-friendly UI** — dark, card-based design that works well on a phone
- **Demo account** — seeded automatically with 6 sample books

## 🛠 Tech stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 24 |
| Backend | Express 4 (REST API) |
| Auth | JSON Web Tokens (`jsonwebtoken`) + bcrypt (`bcryptjs`) |
| Database | SQLite via Node's built-in `node:sqlite` (zero setup — see note below) |
| Frontend | HTML, CSS, vanilla JavaScript (served by Express) |
| Tests | Node's built-in test runner (`node:test`) |
| Hosting | Render (free tier, `render.yaml` included) |

**Why SQLite and not MongoDB?** The original plan used MongoDB + Mongoose.
MongoDB Atlas needs account credentials, so this build uses Node's built-in
SQLite so the app runs anywhere with zero setup. All database code is isolated
in `src/db.js`, so swapping in MongoDB later means rewriting only that file —
see [Switching to MongoDB](#switching-to-mongodb).

## 🖥 What the UI looks like

- **Login screen** — dark hero ("Your books, beautifully organised."), tabs for
  Log in / Create account, and a one-tap **"Try the demo account"** button.
- **Dashboard** — four stat cards (total / want / reading / finished), a search
  bar, status filter, sort dropdown, and an **+ Add book** button.
- **Book cards** — each book shows a coloured cover with title and author,
  status and genre badges, star rating, notes, and Edit/Delete buttons.
- **Add/Edit dialog** — a bottom-sheet style form on mobile with title, author,
  genre, status, rating, cover-colour picker and notes.

## 🚀 Run it locally

Requires Node.js **22.5 or newer** (24 recommended).

```bash
git clone https://github.com/akshayanak001/linspace.git
cd linspace
npm install
npm start
# open http://localhost:3000
```

Optional configuration (copy `.env.example` to `.env`):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `JWT_SECRET` | dev placeholder | Secret used to sign JWTs — set a long random value in production |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `DB_PATH` | `./data/libspace.db` | SQLite database file (created automatically) |
| `SEED_DEMO` | `1` | Set to `0` to disable the demo account seed |

Run the tests:

```bash
npm test
```

## 🔑 Demo login

| Email | Password |
|---|---|
| `demo@libspace.app` | `demo1234` |

The demo account is created automatically on first start with 6 sample books,
so anyone can try the app instantly.

## 🌐 Deploy to Render (free)

1. Push this repo to GitHub.
2. On [render.com](https://render.com): **New → Blueprint**, select this repo.
   Render reads `render.yaml` (free plan, Singapore region, health check at
   `/api/health`, auto-generated `JWT_SECRET`).
3. Click **Apply** and wait for the deploy to finish.
4. Your live URL will look like `https://libspace-xxxx.onrender.com` —
   **add it here once deployed:** **Live demo:** https://libspace-5i6a.onrender.com

Free-tier notes: the service sleeps after ~15 minutes without traffic (first
load then takes up to a minute), and the SQLite database resets when the
service restarts — the demo account and sample books are re-seeded
automatically. For permanent user data, attach a Render persistent disk or
switch to MongoDB Atlas.

## 📡 API reference

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | – | Health check |
| POST | `/api/auth/register` | – | Create account `{name, email, password}` |
| POST | `/api/auth/login` | – | Log in `{email, password}` |
| POST | `/api/auth/logout` | – | Log out (clears cookie) |
| GET | `/api/auth/me` | ✅ | Current user + library stats |
| GET | `/api/books?search=&status=&genre=&sort=` | ✅ | List my books |
| POST | `/api/books` | ✅ | Add a book |
| GET | `/api/books/:id` | ✅ | Get one of my books |
| PUT | `/api/books/:id` | ✅ | Update a book (partial updates allowed) |
| DELETE | `/api/books/:id` | ✅ | Delete a book |

Book fields: `title` (required), `author`, `genre`,
`status` (`want` | `reading` | `finished`), `rating` (1–5 or null),
`notes`, `cover_color` (hex like `#3d405b`).

## 🗂 Project structure

```
linspace/
├── server.js            # entry point — binds 0.0.0.0:$PORT
├── src/
│   ├── app.js           # Express app factory (used by server + tests)
│   ├── routes.js        # auth + book REST endpoints
│   ├── auth.js          # JWT issuing + requireAuth middleware
│   ├── validate.js      # input validation with per-field errors
│   ├── errors.js        # ApiError + centralized error handler
│   └── db.js            # all database code (SQLite) + demo seed
├── public/              # frontend (index.html, styles.css, app.js)
├── tests/app.test.js    # automated tests (auth, CRUD, isolation, validation)
├── docs/                # PROJECT-EXPLAINED.md, VIVA-QUESTIONS.md
├── render.yaml          # one-click Render deployment
└── .env.example         # configuration template
```

## Switching to MongoDB

The planned stack was MongoDB + Mongoose. To switch:

1. Create a free cluster on MongoDB Atlas and copy the connection string.
2. `npm install mongoose` and add `MONGODB_URI` to your environment.
3. Rewrite the functions in `src/db.js` (`createUser`, `findUserByEmail`,
   `createBook`, `listBooks`, …) using Mongoose models with the same shapes:
   a `User` schema (name, unique email, passwordHash) and a `Book` schema
   with a `userId` reference. Routes, auth and validation stay unchanged.

## 📄 Resume bullet points

Copy-paste ready for a resume or LinkedIn:

- Built **LibSpace**, a full-stack personal library web app (Node.js, Express,
  REST API) with user registration/login, bcrypt password hashing and JWT-based
  authentication protecting all book-management routes.
- Implemented per-user **CRUD** for books with reading-status tracking
  (want/reading/finished), star ratings, search, filtering and sorting, plus
  input validation and centralized error handling.
- Enforced **data isolation** between users (ownership-scoped queries) and
  verified behaviour with an automated test suite covering auth, CRUD,
  validation and cross-user access control.
- Designed a responsive, mobile-first UI and deployed the app to the cloud
  (Render) with a seeded demo account for instant evaluation.

## 📚 Original project documents

The original Naan Mudhalvan planning documents (`LibSpace .docx`,
`Project Planning Phase.docx`) are kept in this repository for reference.
