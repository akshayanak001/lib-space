# LibSpace — Viva & Interview Questions (with easy answers)

Short, honest answers you can actually say out loud. Learn the **bold idea**
in each answer; the rest is support. If you don't know something in the viva,
say "We used X in this project; I know Y exists but we didn't implement it" —
honesty scores better than bluffing.

---

### 1. What is your project?
**LibSpace is a personal library web app.** Users create an account and manage
their own book collection — books they want to read, are reading, and have
finished — with ratings, genres, notes, search and filters. Each user's
library is private.

### 2. What technologies did you use?
**Node.js and Express for the backend, HTML/CSS/JavaScript for the frontend,
JWT and bcrypt for security, and SQLite for the database.** It is deployed on
Render's free tier.

### 3. What is Node.js? Why use it?
**Node.js runs JavaScript on the server**, outside the browser. We used it
because our whole project — frontend and backend — is then one language, and
it is fast for web apps that mostly wait for database and network responses.

### 4. What is Express?
**Express is a framework on top of Node.js that simplifies building web
servers.** Instead of handling raw HTTP ourselves, we write things like
"when a POST request comes to `/api/books`, run this function" — those are
called **routes**.

### 5. What is a REST API?
**A REST API is a set of URLs that represent resources, using HTTP methods as
actions.** In LibSpace: `GET /api/books` lists books, `POST /api/books` adds
one, `PUT /api/books/5` updates book 5, `DELETE /api/books/5` removes it.
Data is exchanged as JSON.

### 6. What does CRUD mean?
**Create, Read, Update, Delete** — the four basic data operations. Our book
module implements all four, which was a core project requirement.

### 7. How does registration work in your app?
The user submits name, email and password. **We validate the input, check the
email isn't already registered, hash the password with bcrypt, save the user,
and return a JWT** so they are logged in immediately.

### 8. Why hash passwords? What is bcrypt?
**If we stored plain passwords and the database leaked, every account would be
compromised.** Bcrypt is a one-way hashing function designed for passwords —
it is deliberately slow, which makes brute-force attacks expensive, and it
adds a random "salt" so identical passwords produce different hashes. We can
verify a password but never read it back.

### 9. What is JWT? How does login stay logged in?
**A JWT (JSON Web Token) is a signed digital ID card.** After login, the
server creates a token containing the user ID and signs it with a secret key.
The browser sends it with every request; the server verifies the signature
instead of asking for the password again. Because the signature can't be
forged without the secret, the server can trust it. Our token is stored in an
**httpOnly cookie**, so page JavaScript cannot read it — that protects it
from XSS attacks.

### 10. What is middleware? Give an example from your project.
**Middleware is code that runs before the route handler, like a security guard
at the door.** Our `requireAuth` middleware checks the JWT on every book
request. If the token is missing or invalid, it rejects the request with
401 Unauthorized before any book code runs. We also have a centralized
**error-handling middleware** that formats all error responses consistently.

### 11. How do you make sure one user can't access another's books?
**Every book row stores its owner's `user_id`, and every query filters by the
logged-in user's ID.** So `GET /api/books/5` actually asks the database for
"book 5 **belonging to me**". If it belongs to someone else, the answer is
"not found". We have an automated test that proves user B cannot view, edit
or delete user A's book.

### 12. Your plan said MongoDB. Why is the database SQLite?
Honest answer: **MongoDB Atlas needs cloud credentials, so the project
wouldn't run for anyone who clones it. SQLite is built into Node.js 24, so
the app runs anywhere with zero setup, including free hosting.** We isolated
all database code in one file (`src/db.js`), so switching to MongoDB with
Mongoose later only means rewriting that file — the API, auth and frontend
stay the same. The schemas map directly: a User collection and a Book
collection with a `userId` reference.

### 13. SQL vs NoSQL — what's the difference?
**SQL databases (like SQLite/MySQL) store data in tables with fixed columns
and relationships between tables. NoSQL databases (like MongoDB) store
flexible documents, similar to JSON objects.** Our data is naturally
relational — users have many books — so tables fit well. MongoDB would also
work; it is a trade-off, not right vs wrong.

### 14. What validation did you implement?
**Server-side validation on every input**: email format, password minimum
length, book title required, rating must be 1–5, status must be one of
want/reading/finished, length limits, and so on. Errors return per-field
messages the frontend displays next to the form fields. We validate on the
server because frontend validation can be bypassed.

### 15. What is centralized error handling?
**Instead of every route formatting its own errors, routes throw an
`ApiError` with a status code and message, and one error-handling middleware
turns it into a consistent JSON response.** Unexpected errors return a generic
500 message without leaking internal details.

### 16. How does logout work with JWT?
JWTs are stateless, so **logout clears the cookie** in the browser, and the
client no longer presents a token. The token itself expires after 7 days.
(A stricter approach is a server-side token blacklist — we know about it but
didn't need it for this project.)

### 17. How did you test the project?
**We wrote 9 automated tests using Node's built-in test runner.** They start
the real server and simulate users: registration, login, wrong passwords,
book CRUD, search/filter, validation failures, and cross-user isolation.
Running `npm test` executes all of them; all pass.

### 18. How is the app deployed?
**On Render's free tier, using a `render.yaml` blueprint file** that defines
the build command, start command, region and health-check endpoint
(`/api/health`). The server binds to `0.0.0.0` on the port Render provides.
The JWT secret is generated by Render, never committed to GitHub.

### 19. What is a health-check endpoint?
**A simple URL (`/api/health`) that returns `{"status":"ok"}`** so the hosting
platform can verify the app is alive. Ours is deliberately fast and doesn't
touch the database.

### 20. What are environment variables? Why use them?
**Configuration values kept outside the code**, like `PORT`, `JWT_SECRET` and
`DB_PATH`. They let the same code run locally and in production with different
settings, and keep secrets out of the Git repository. We provide a
`.env.example` template with safe placeholder values.

### 21. What was the hardest part / what did you learn?
Pick the true one for you. Safe honest options:
- "Understanding the **authentication flow** — how bcrypt, JWT and middleware
  work together — was the biggest learning."
- "Learning that **security must be enforced on the server**: hiding buttons
  in the UI is not protection; the ownership check in every query is."
- "Deploying to the cloud taught us about **environment variables, ports and
  health checks** — things that don't exist when running on localhost."

### 22. What would you add next?
Good honest roadmap answers: **book cover images via an ISBN lookup API,
reading goals and progress pages, password reset by email, sharing a public
shelf link, and migrating the database layer to MongoDB Atlas** for permanent
cloud data.

### 23. Is the demo account safe to share publicly?
Yes — **it only contains sample books**, and anyone can register their own
account. It exists so evaluators can try the app instantly without signing
up. Real user passwords are still bcrypt-hashed like everyone else's.

### 24. Explain your project architecture in 30 seconds.
"**The frontend is HTML, CSS and JavaScript served by an Express server. The
frontend talks to a REST API. Auth routes handle registration and login with
bcrypt-hashed passwords and JWT tokens; middleware verifies the token on
every book route. Books are stored in a database table linked to the user, so
each library is private. Everything is tested automatically and deployed on
Render.**"

---

## Quick-fire definitions

| Term | One-line meaning |
|---|---|
| API | A defined way for two programs to talk to each other |
| Endpoint | One specific URL in an API, e.g. `POST /api/books` |
| JSON | Text format for data, like `{"title": "Dune"}` |
| Hashing | One-way scrambling; you can verify but not reverse |
| Token | A signed proof of identity the client presents |
| Middleware | Code that runs before the main handler (guard/checker) |
| Schema | The defined shape/structure of stored data |
| Foreign key | A column linking one table's row to another's (`user_id`) |
| Status codes | 200 OK, 201 Created, 400 bad input, 401 not logged in, 404 not found, 409 conflict, 500 server error |
| Deployment | Putting the app on a public server so anyone can use it |
