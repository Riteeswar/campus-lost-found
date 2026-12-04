# Campus Lost & Found Portal

A full-stack, database-driven web application where students of Sai University can report
lost items, post items they have found, search the listings, and submit claims to recover
their belongings. Includes a student dashboard and an admin dashboard with moderation tools
and live statistics.

Built for **Web Technology and Internet Programming — Individual Project**
(Sai University, School of Computing and Data Science, B.Tech CSE, AY 2026–27).

---

## Table of contents

1. [Feature checklist](#1-feature-checklist)
2. [Tech stack](#2-tech-stack)
3. [Folder structure](#3-folder-structure)
4. [Getting started](#4-getting-started)
5. [Environment variables](#5-environment-variables)
6. [Demo accounts](#6-demo-accounts)
7. [API reference](#7-api-reference)
8. [How authentication works](#8-how-authentication-works)
9. [Security measures](#9-security-measures)
10. [The custom feature](#10-the-custom-feature)
11. [Testing with Postman](#11-testing-with-postman)
12. [Deployment](#12-deployment)
13. [Troubleshooting](#13-troubleshooting)
14. [Project report and AI disclosure](#14-project-report-and-ai-disclosure)

---

## 1. Feature checklist

| # | Requirement (from the specification) | Where it is implemented |
|---|---|---|
| 1 | Home page with recent items, quick search, filters | `public/index.html` + `public/js/home.js` (landing), `public/browse.html` + `public/js/browse.js` (search, filters, pagination) |
| 2 | Registration, login, logout, protected access | `src/controllers/authController.js`, `src/middleware/auth.js`, `public/login.html`, `public/register.html` |
| 3 | Report form: name, category, description, location, date, type, optional image | `public/report.html`, `public/js/report.js`, `src/middleware/upload.js` |
| 4 | Search by keyword + filter by category, location, listing type, date sorting | `src/controllers/itemController.js` (`buildItemFilter`, `buildSort`), `public/browse.html`, `public/js/browse.js` |
| 5 | Claim management: submit, review, approve, reject, status updates | `src/controllers/claimController.js`, `public/js/item.js` |
| 6 | User dashboard: my listings, my claims, claims received | `public/dashboard.html`, `public/js/dashboard.js` |
| 7 | Admin dashboard: manage listings and claims, statistics | `public/admin.html`, `public/js/admin.js`, `src/controllers/adminController.js` |
| 8 | Custom feature: date sorting + campus-building filter + duplicate alert | `src/utils/duplicates.js`, `GET /api/items/duplicates`, `public/js/report.js` |
| 9 | 10+ sample records + demo admin/student users | `seed/seed.js` (14 items, 4 users, 4 claims) |
| 10 | 8+ API test cases documented | `postman/Campus_Lost_Found.postman_collection.json` (41 requests, 92 assertions), `docs/API_TESTING.md` |

Everything is server-rendered-free: the frontend is plain HTML/CSS/ES modules that talk to a
REST API. There is no framework, no build step, and no bundler — `npm start` is the whole toolchain.

---

## 2. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | Semantic HTML5, CSS3 (custom, no framework), JavaScript ES6 modules | Meets the syllabus directly and keeps every line readable during the viva |
| Backend | Node.js + Express 4 | Minimal, well documented, easy to explain |
| Database | MongoDB + Mongoose 8 | Document model fits flexible item reports; Mongoose adds schemas and validation |
| Auth | JSON Web Tokens (`jsonwebtoken`) + `bcryptjs` | Stateless, easy to test in Postman, no session store to deploy |
| Uploads | `multer` (disk storage, validated) | Standard Express file-upload middleware |
| Validation | `express-validator` + Mongoose schema rules | Two independent layers |
| Security | `helmet`, `express-rate-limit`, output sanitisation, safe DOM rendering | Defence in depth |
| Logging | `morgan` | Request logs while developing |

---

## 3. Folder structure

```
campus-lost-found/
├── server.js                       # entry point: load env -> connect DB -> listen
├── package.json
├── .env.example                    # copy to .env
├── .gitignore
├── README.md
│
├── src/
│   ├── app.js                      # Express app: middleware order, routes, error handling
│   ├── config/
│   │   ├── env.js                  # reads + validates environment variables
│   │   └── db.js                   # Mongoose connection
│   ├── models/
│   │   ├── User.js                 # name, email, password (bcrypt), role
│   │   ├── Item.js                 # a lost/found report
│   │   └── Claim.js                # a claim on an item
│   ├── controllers/
│   │   ├── authController.js       # register, login, me, logout, update profile
│   │   ├── itemController.js       # list/search/filter, CRUD, duplicates, stats
│   │   ├── claimController.js      # submit, list, approve/reject, withdraw
│   │   └── adminController.js      # statistics, all items, all claims, moderation
│   ├── routes/
│   │   ├── index.js                # mounts everything under /api
│   │   ├── authRoutes.js
│   │   ├── itemRoutes.js
│   │   ├── claimRoutes.js
│   │   └── adminRoutes.js
│   ├── middleware/
│   │   ├── auth.js                 # protect, adminOnly, optionalAuth, signToken
│   │   ├── upload.js               # multer config + safe file handling
│   │   ├── validate.js             # express-validator -> 400 JSON
│   │   └── errorHandler.js         # notFound + central error handler
│   └── utils/
│       ├── ApiError.js             # error class carrying an HTTP status
│       ├── asyncHandler.js         # forwards async errors to Express
│       ├── sanitize.js             # strip HTML tags, escape regex, id check
│       └── duplicates.js           # CUSTOM FEATURE: similar item detection
│
├── seed/
│   └── seed.js                     # demo users, 14 items, 4 claims
│
├── public/                         # the frontend (served statically by Express)
│   ├── index.html                  # landing page: hero, counters, categories, recent items
│   ├── browse.html                 # search + filters + pagination over all reports
│   ├── login.html
│   ├── register.html
│   ├── report.html                 # create + edit report (with duplicate alert)
│   ├── item.html                   # item detail + claims
│   ├── dashboard.html              # student dashboard
│   ├── admin.html                  # admin dashboard
│   ├── css/
│   │   └── styles.css              # single responsive stylesheet
│   ├── js/
│   │   ├── api.js                  # fetch wrapper + endpoint helpers
│   │   ├── ui.js                   # DOM helpers, badges, toasts
│   │   ├── auth.js                 # session helpers + shared header
│   │   ├── auth-page.js            # login + register forms
│   │   ├── home.js                 # landing page: counters, category tiles, recent items
│   │   ├── browse.js               # search / filter / sort / pagination
│   │   ├── report.js               # create / edit + duplicate alert
│   │   ├── item.js                 # detail page + claim flow
│   │   ├── dashboard.js            # student dashboard
│   │   └── admin.js                # admin dashboard
│   └── uploads/                    # uploaded item images (.gitkeep tracked)
│
├── postman/
│   └── Campus_Lost_Found.postman_collection.json   # 28 requests with test scripts
│
└── docs/
    ├── VIVA_WALKTHROUGH.md         # requirement -> code map, plus likely viva questions
    └── API_TESTING.md              # the 8+ test cases table
```

---

## 4. Getting started

### Prerequisites

- Node.js 18 or newer (`node -v`)
- MongoDB 6/7 installed locally **or** a free MongoDB Atlas cluster
- npm

### Steps

```bash
# 1. install dependencies
npm install

# 2. create your environment file
cp .env.example .env
#    then edit .env and set MONGO_URI + JWT_SECRET

# 3. start MongoDB (skip if you use Atlas)
#    macOS (Homebrew):  brew services start mongodb-community
#    Windows:           net start MongoDB
#    Linux:             sudo systemctl start mongod

# 4. load demo data (4 users, 14 items, 4 claims)
npm run seed

# 5. run the server
npm start          # or: npm run dev  (restarts on file changes)
```

Open <http://localhost:5000>. The API root is <http://localhost:5000/api> and the health
check is <http://localhost:5000/api/health>.

### Useful scripts

| Command | What it does |
|---|---|
| `npm start` | Start the server |
| `npm run dev` | Start with `node --watch` (auto restart) |
| `npm run seed` | Insert demo users, items and claims (idempotent) |
| `npm run seed:fresh` | Delete all items and claims first, then seed |
| `npm run check:db` | Diagnose the MongoDB layer: connection, write/read, indexes, aggregations, seeded data |
| `npm run test:api` | Run all 41 Postman requests with Newman and write `postman/api-test-report.html` |

---

## 5. Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `5000` | HTTP port |
| `NODE_ENV` | `development` | `production` hides stack traces and enables stricter checks |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/campus_lost_found` | Database connection string |
| `JWT_SECRET` | – (required) | Signs the tokens; must be at least 16 characters |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `UPLOAD_MAX_MB` | `2` | Maximum image size |
| `CORS_ORIGIN` | empty | Comma-separated list, only needed if the frontend is hosted separately |
| `SEED_*_EMAIL/PASSWORD` | see `.env.example` | Demo credentials created by the seed script |

---

## 6. Demo accounts

Created by `npm run seed`:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@saiuniversity.edu.in` | `Admin@123` |
| Student | `riteeswar.c-29@scds.saiuniversity.edu.in` | `Student@123` |
| Student | `ananya.sharma@saiuniversity.edu.in` | `Student@123` |
| Student | `karthik.reddy@saiuniversity.edu.in` | `Student@123` |

The seed also creates 14 realistic campus items (laptops, ID cards, hostel keys, notes,
earbuds, an umbrella…) and 4 claims in pending / approved / rejected states so every screen
has something to show.

---

## 7. API reference

Base URL: `http://localhost:5000/api`
Authenticated routes need the header `Authorization: Bearer <token>`.

### Auth

| Method | Endpoint | Access | Success | Notes |
|---|---|---|---|---|
| POST | `/auth/register` | Public | `201` | `{ name, email, password }` → `{ token, user }` |
| POST | `/auth/login` | Public | `200` | `{ email, password }` → `{ token, user }` |
| POST | `/auth/logout` | Private | `200` | Client discards the token |
| GET | `/auth/me` | Private | `200` | Current user (never the password) |
| PATCH | `/auth/me` | Private | `200` | Update name / phone / password |

### Items

| Method | Endpoint | Access | Success | Notes |
|---|---|---|---|---|
| GET | `/items` | Public | `200` | Filters: `q`, `category`, `location`, `type`, `status`, `sort`, `page`, `limit` |
| GET | `/items/meta` | Public | `200` | Categories, locations and `counts` (byType, byStatus, byCategory) for the filters and tiles |
| GET | `/items/stats/summary` | Public | `200` | Totals for the home page banner |
| GET | `/items/duplicates` | Public | `200` | **Custom feature** – similar recent items |
| GET | `/items/mine` | Private | `200` | My reports |
| GET | `/items/:id` | Public | `200` | `{ item, claims, canManage }` |
| POST | `/items` | Private | `201` | JSON or `multipart/form-data` with `image` |
| PUT / PATCH | `/items/:id` | Owner / admin | `200` | Update (partial allowed on PATCH) |
| DELETE | `/items/:id` | Owner / admin | `200` | Also deletes its claims and image |

`sort` accepts `newest`, `oldest`, `event_newest`, `event_oldest`
(the last two sort by the date the item was actually lost/found).

### Claims

| Method | Endpoint | Access | Success | Notes |
|---|---|---|---|---|
| POST | `/items/:id/claims` | Private | `201` | `{ message, contact? }` |
| GET | `/items/:id/claims` | Owner / admin | `200` | Claims on one item |
| GET | `/claims/mine` | Private | `200` | Claims I submitted |
| GET | `/claims/received` | Private | `200` | Claims on my items |
| GET | `/claims/:id` | Claimant / owner / admin | `200` | Single claim |
| PATCH | `/claims/:id` | Owner / admin | `200` | `{ status: "Approved" \| "Rejected", reviewNote? }` |
| DELETE | `/claims/:id` | Claimant (pending) / admin | `200` | Withdraw |

### Admin (all require `role: "admin"`)

| Method | Endpoint | Success | Notes |
|---|---|---|---|
| GET | `/admin/stats` | `200` | Item, claim and user totals + per-category breakdown |
| GET | `/admin/items` | `200` | All listings, same filters as `/items` |
| PATCH | `/admin/items/:id/status` | `200` | `{ status: "Open" \| "Claimed" \| "Resolved" }` |
| DELETE | `/admin/items/:id` | `200` | Remove any listing |
| GET | `/admin/claims` | `200` | Every claim, filter with `?status=` |
| GET | `/admin/users` | `200` | Registered users |

### Response format

Success:

```json
{
  "success": true,
  "message": "Report submitted successfully.",
  "data": { "_id": "…", "title": "Blue Nike Water Bottle", "status": "Open" },
  "possibleDuplicates": []
}
```

Error:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "email", "message": "A valid email address is required" }]
}
```

Status codes used: `200` OK, `201` Created, `400` bad input / business rule violation,
`401` missing or invalid token, `403` authenticated but not allowed, `404` not found,
`429` too many auth attempts, `500` unexpected server error.

---

## 8. How authentication works

This project uses **JWT (token) authentication**, not server sessions.

```
register / login  ──►  server hashes & verifies password with bcryptjs
                       signs a JWT: { id, role } (7 day expiry)
                       returns { token, user }
        │
        ▼
browser stores token in localStorage (key: clf_token)
        │
        ▼
every request sends:  Authorization: Bearer <token>
        │
        ▼
protect middleware:  verifies signature ──► loads user ──► req.user
adminOnly middleware: req.user.role === 'admin' ? next() : 403
```

**Why JWT over express-session**

- No session store to configure, so deployment is one process and one database.
- Postman testing is trivial: paste the token into an `Authorization` header.
- Horizontal scaling needs no sticky sessions.

**Trade-off, stated honestly:** a JWT cannot be revoked before it expires. That is why the
lifetime is short (7 days), the token contains only an id and a role (no personal data), and
logout simply discards it on the client. A production system would add a refresh-token table
or a token version field on the user document.

**Password storage:** `bcryptjs` with 10 salt rounds in a `pre('save')` hook; the field is
`select: false` so it is never returned by accident.

---

## 9. Security measures

| Threat | Defence | File |
|---|---|---|
| Password theft from DB | bcrypt hashing, field excluded from queries | `src/models/User.js` |
| Session hijacking | Short-lived signed JWT, signature verified on every request | `src/middleware/auth.js` |
| Brute force on login | 20 attempts / 15 min per IP | `src/routes/authRoutes.js` |
| Stored XSS | Server strips all HTML tags; frontend only uses `textContent` | `src/utils/sanitize.js`, `public/js/ui.js` |
| Reflected XSS | helmet CSP with `script-src 'self'`, no inline scripts anywhere | `src/app.js` |
| NoSQL injection | express-validator whitelists every input; query values escaped before regex use | `src/routes/*`, `src/utils/sanitize.js` |
| Malicious upload | MIME + extension whitelist, generated filename, 2 MB cap | `src/middleware/upload.js` |
| Path traversal | uploads written with a random name inside a fixed folder | `src/middleware/upload.js` |
| Broken access control | `protect` + ownership checks in every write controller, `adminOnly` on `/api/admin` | controllers |
| Leaking other users' claims | claims returned only to owner/admin | `src/controllers/claimController.js` |
| Oversized JSON payloads | `express.json({ limit: '1mb' })` | `src/app.js` |

---

## 10. The custom feature

**Date sorting + campus-building filter + duplicate-item alert** (all three were listed as
acceptable custom features in the brief; this project implements the trio together).

1. **Date sorting** — `GET /api/items?sort=event_newest` sorts by the date the item was lost
   or found, while `sort=newest` sorts by the time the report was created. Both are exposed
   in the home page "Sort by" dropdown.

2. **Campus-building filter** — `GET /api/items?location=Central Library` matches partially
   and case-insensitively; the dropdown is populated from the locations that actually exist
   in the database (`/api/items/meta`), each with a count.

3. **Duplicate-item alert** — before and during submission the portal looks for similar
   recent listings:

   ```
   GET /api/items/duplicates?title=Black Dell laptop&category=Electronics
                            &location=Central Library&type=Lost
   ```

   Scoring (`src/utils/duplicates.js`):

   | Signal | Points |
   |---|---|
   | Opposite listing type (a Lost report vs an existing Found report) | +3 |
   | Same category | +2 |
   | Same / overlapping location | +2 |
   | Created within the last 7 days | +1 |
   | Title shares a meaningful word | +1 |

   Anything scoring ≥ 4 from the last 45 days is shown. The alert is **non-blocking**: the
   student sees the matches with links and can still post. `POST /api/items` repeats the
   check and returns `possibleDuplicates` in its `201` response.

---

## 11. Testing with Postman

1. Import `postman/Campus_Lost_Found.postman_collection.json`.
2. Run the requests in order. `04`, `05` and `06` log in the two students and the admin, saving
   their tokens into collection variables, so every later request is already authenticated.
3. `Runner → Run collection` executes all 41 requests and prints a pass/fail summary you can
   screenshot for the submission.

From a terminal, with an HTML report written to `postman/api-test-report.html`:

```bash
npm run test:api
```

The table of the required test cases (success, invalid input, CRUD, claim flow,
unauthorized/forbidden) is in [`docs/API_TESTING.md`](docs/API_TESTING.md).

Quick curl alternative:

```bash
# login and capture the token
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@saiuniversity.edu.in","password":"Admin@123"}' \
  | python -c "import sys,json;print(json.load(sys.stdin)['data']['token'])")

# list items
curl -s "http://localhost:5000/api/items?type=Lost&sort=newest&limit=3" | python -m json.tool

# admin statistics
curl -s http://localhost:5000/api/admin/stats -H "Authorization: Bearer $TOKEN" | python -m json.tool
```

---

## 12. Deployment

Full step-by-step guide: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — MongoDB Atlas + Render,
including the free-tier caveats and a verification checklist.

The short version:

1. **Database** — create a free M0 cluster on MongoDB Atlas, allow `0.0.0.0/0`, and copy the
   `mongodb+srv://` string with `/campus_lost_found` as the database name.
2. **Seed it from your laptop** — point `MONGO_URI` in `.env` at Atlas, then
   `npm run check:db` and `npm run seed`. Render's free plan has no shell, so the data must be
   loaded this way.
3. **Deploy** — Render → *New +* → *Blueprint* → pick this repository. `render.yaml` configures
   the build (`npm install`), start (`npm start`), health check (`/api/health`) and generates
   `JWT_SECRET`; you only paste `MONGO_URI` when prompted.
4. **Verify** — `/api/health` returns 200, the home page shows the seeded items, and the admin
   login reaches the dashboard.

> **Uploads on free hosting:** Render's filesystem is ephemeral, so uploaded images are lost on
> redeploy. Use an external `https://` image URL, attach a Render Disk (paid), or move uploads to
> a bucket. Everything else, including all data, lives in Atlas and persists.

## 13. Troubleshooting

Run `npm run check:db` first — it reports exactly which part of the database layer is failing.

| Symptom | Cause / fix |
|---|---|
| `MongoDB connection error: connect ECONNREFUSED` | MongoDB is not running, or `MONGO_URI` is wrong |
| `Failed to start server` on Render | `MONGO_URI` missing, or Atlas IP allowlist blocks the host |
| `401 Invalid token` after a restart | `JWT_SECRET` changed — log in again |
| `429 Too many attempts` | Rate limit hit; wait 15 minutes or restart the server |
| Images not showing after upload | `public/uploads` must be writable; check the file was created |
| Empty home page | Run `npm run seed` |
| `EADDRINUSE :5000` | Another process uses the port: `PORT=5001 npm start` |

---

## 14. Project report and AI disclosure

For the report and viva:

- [`docs/VIVA_WALKTHROUGH.md`](docs/VIVA_WALKTHROUGH.md) maps every requirement in the brief
  to the exact files and functions, explains the request lifecycle, and lists the questions
  most likely to be asked with short answers.
- [`docs/API_TESTING.md`](docs/API_TESTING.md) contains the API test-case table.

**AI-use disclosure (edit to match your actual use):** parts of this codebase were drafted
with the assistance of an AI coding assistant, then reviewed, run and tested by me. I can
explain every file: the request lifecycle, the JWT flow, the Mongoose schemas, the claim state
machine and the duplicate-scoring logic. Any AI assistance must be disclosed in the report in
the section prescribed by the university.
