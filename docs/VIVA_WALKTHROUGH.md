# Viva / demonstration walkthrough

Everything you need to explain the project in five minutes, then defend it for ten.
Read this once end to end before the demo.

---

## 1. The 30-second summary

> "It is a full-stack MERN-style application — Node.js and Express on the server, MongoDB with
> Mongoose for storage, and a plain HTML/CSS/ES-module frontend served by the same Express app.
> Students register and log in; the server issues a signed JWT. A logged-in student can report a
> lost or found item with an optional photo, search and filter everyone's reports, and claim an
> item that belongs to them. The item owner or an admin approves or rejects that claim, which
> moves the item from `Open` to `Claimed` and finally `Resolved`. There are two dashboards — a
> student one and an admin one with moderation tools and live statistics. My custom feature adds
> date sorting, a campus-building filter and a duplicate-item alert that warns a student when a
> similar item was already reported."

---

## 2. Request lifecycle (draw this on the board)

```
Browser (public/js/*.js)
  │  fetch('/api/items?q=laptop', { headers: { Authorization: 'Bearer …' } })
  ▼
server.js → src/app.js
  │  helmet → morgan → express.json → express.static → /api routes
  ▼
src/routes/itemRoutes.js
  │  protect (verify JWT, load user) → express-validator rules → validate
  ▼
src/controllers/itemController.js
  │  buildItemFilter() → Item.find().populate().sort().skip().limit()
  ▼
MongoDB (Mongoose model src/models/Item.js)
  ▼
res.status(200).json({ success, count, pagination, data })
  │
  ▼
public/js/browse.js → renderItems() → DOM nodes built with el() and textContent
```

If any layer throws, `asyncHandler` forwards the error to
`src/middleware/errorHandler.js`, which decides the status code and returns
`{ success: false, message, errors? }`. **That is why every error in Postman is clean JSON.**

---

## 3. Requirement → code map

| Brief requirement | Exact place to open |
|---|---|
| Home page with recent items + search | `public/index.html` + `public/js/home.js` (counters, category tiles, recent items); full search on `public/browse.html` + `public/js/browse.js` (`loadItems`, `renderItems`) |
| Registration | `POST /api/auth/register` → `src/controllers/authController.js: register` |
| Login | `POST /api/auth/login` → `authController.login` (`comparePassword`) |
| Logout | `POST /api/auth/logout` + `public/js/auth.js: logout` (clears localStorage) |
| Protected access | `src/middleware/auth.js: protect` |
| Role protection (admin) | `src/middleware/auth.js: adminOnly`, mounted in `src/routes/adminRoutes.js` |
| Report form (all fields + image) | `public/report.html`, `public/js/report.js`, `src/middleware/upload.js` |
| Edit / delete (authorized) | `itemController.updateItem` / `deleteItem` with ownership check |
| Keyword search | `itemController.buildItemFilter` — `$or` regex over title, description, location |
| Category / location / type filters | same function, steps 2–4 |
| Date sorting | `itemController.buildSort` — `event_newest` / `event_oldest` sort by `date` |
| Claim submission | `claimController.createClaim` |
| Claim review / approve / reject | `claimController.updateClaimStatus` |
| User dashboard | `public/dashboard.html` + `public/js/dashboard.js` (3 tabs) |
| Admin dashboard + statistics | `public/admin.html` + `adminController.getStats` (12 parallel counts) |
| Custom feature | `src/utils/duplicates.js` + `GET /api/items/duplicates` + duplicate panel in `report.js` |
| 10+ sample records | `seed/seed.js` — 14 items, 4 users, 4 claims |
| 8+ API tests | `postman/Campus_Lost_Found.postman_collection.json` — 28 requests |
| Validation | `src/routes/*Routes.js` (express-validator) + `src/models/*.js` (Mongoose) |
| Error handling | `src/middleware/errorHandler.js` |
| Persistence | `src/config/db.js` (Mongoose connection), schemas in `src/models/` |

---

## 4. The data model

```
User                      Item                          Claim
────                      ────                          ─────
_id                       _id                           _id
name                      title                         item      ──► Item._id
email (unique)            description                   claimant  ──► User._id
password (bcrypt,         category  (enum of 6)         message   (proof)
  select:false)           location                      contact
role  (user | admin)      date                          status    (Pending|Approved|Rejected)
phone                     type      (Lost | Found)      reviewedBy ──► User._id
createdAt/updatedAt       imageUrl                      reviewedAt
                          status    (Open|Claimed|       reviewNote
                                     Resolved)
                          reportedBy ──► User._id
                          createdAt/updatedAt
```

Relationships: one **User** has many **Items**; one **Item** has many **Claims**; one **User**
has many **Claims**. A unique compound index on `{ item, claimant }` stops double claiming.

### Claim state machine

```
                 approve (owner/admin)          owner marks resolved
  Pending ──────────────────────────► Approved ─────────────────────► item: Resolved
     │                                    │
     │ reject (owner/admin)               └─► item becomes "Claimed"
     ▼
  Rejected  (item stays "Open")

  Approving one claim auto-rejects the other pending claims on the same item.
```

---

## 5. Points that earn marks — be ready to point at them

1. **Two independent validation layers.** express-validator checks the HTTP input; Mongoose
   checks the document again. If someone calls the model directly, it is still safe.
2. **A real authorization check, not just authentication.** `protect` proves *who* you are;
   each write controller then compares `item.reportedBy` with `req.user._id` and throws
   `403` if they differ. Test case 18 demonstrates it.
3. **Central error handling.** `ApiError.badRequest(...)` carries the status, and
   `errorHandler` maps Mongoose's `ValidationError`, `CastError` and duplicate-key `11000`
   into correct `400`s instead of generic `500`s.
4. **XSS defence in depth.** The server strips tags (`stripTags`), the client never uses
   `innerHTML` (only `textContent`), and helmet's CSP blocks inline scripts. Try typing
   `<script>alert(1)</script>` into the description — it is stored and shown as plain text.
5. **Regex escaping.** Search terms pass through `escapeRegex`, so `.*` or `a(b` cannot break
   or abuse the query.
6. **Uploads are not trusted.** MIME type *and* extension whitelist, generated filename
   (so `../../server.js` is impossible), 2 MB cap, and the file is deleted when the item is.
7. **Indexes for the query patterns actually used** — `{ type, category, createdAt }`,
   plus indexes on `location`, `status` and `reportedBy`.
8. **The duplicate check never blocks a submission.** It is advisory by design; the server
   also returns it inside the `201` response.

---

## 6. Likely viva questions

**Q: Why JWT instead of sessions?**
Stateless: nothing to store on the server, so it scales and deploys as one process, and Postman
testing is a single header. The trade-off is that a token cannot be revoked before expiry, so
the lifetime is 7 days and logout clears it client-side. A session would need a store and a
cookie, and CSRF protection.

**Q: Where exactly is the password hashed, and with what?**
`src/models/User.js`, a `pre('save')` hook using `bcryptjs` with 10 salt rounds. The hook only
runs when `isModified('password')`, so saving a user for another reason does not re-hash an
already hashed value. `select: false` keeps the hash out of every query result.

**Q: How does the frontend know the user is an admin?**
Two places, deliberately: `public/js/auth.js: isAdmin()` hides the Admin link and
`requireAdmin()` guards `admin.html`; the real boundary is `adminOnly` on the server, which
returns `403` regardless of what the browser does.

**Q: What happens if two students claim the same item?**
Both claims are `Pending`. When the owner approves one, `updateClaimStatus` sets the item to
`Claimed` and runs `Claim.updateMany` to reject the others with an explanatory note.

**Q: How does the search work, exactly?**
`buildItemFilter` builds `{ $or: [ {title: /term/i}, {description: /term/i}, {location: /term/i} ] }`
and adds `category`, `type`, `status` as exact matches and `location` as a case-insensitive
partial match. The term is passed through `escapeRegex` first. Results are paginated with
`skip`/`limit` and the total comes from a parallel `countDocuments`.

**Q: Why two sort modes?**
`newest` is about the report (when it was posted); `event_newest` is about the incident (when
the item was actually lost or found). They differ when someone reports an item a week late.

**Q: How is the duplicate score computed and why those weights?**
Opposite type (+3) is the strongest signal — a "Lost" report most likely matches an existing
"Found" report. Category (+2) and location (+2) narrow it down; recency (+1) and a shared
title word (+1) break ties. The threshold of 4 means "opposite type + one more signal", which
keeps the alert useful instead of noisy.

**Q: What if MongoDB is down?**
`connectDB` fails fast and `server.js` exits with a clear message rather than serving a
half-working API. If the connection drops mid-run, the query rejects, `asyncHandler` forwards
it, and `errorHandler` returns `500` with a JSON body (the stack only in development).

**Q: How would you add a "notifications" feature?**
Add a `Notification` model (`user`, `type`, `message`, `read`, `ref`), create one inside
`createClaim` (notify the owner) and `updateClaimStatus` (notify the claimant), then add
`GET /api/notifications` and a bell in `mountHeader`. No schema changes are needed elsewhere.

**Q: What did you do for security?**
Walk through the table in README section 9 — bcrypt, JWT verification, rate limiting on auth,
input whitelisting, tag stripping, safe DOM rendering, CSP, upload validation, ownership
checks, payload limits.

**Q: Why is `public/uploads` in `.gitignore`?**
Uploaded files are user data, not source. Only `.gitkeep` is tracked so the folder exists
after cloning. On an ephemeral host the folder is recreated at boot by `src/middleware/upload.js`.

---

## 7. Small modifications you may be asked to make live

**a) Add a new category, e.g. "Sports Equipment".**
1. `src/models/Item.js` → add `'Sports Equipment'` to the `CATEGORIES` array.
2. That is enough: the report form, the filter dropdown and the admin filters all read that
   array through `GET /api/items/meta`. Restart the server.

**b) Add a "colour" field to items.**
1. `src/models/Item.js` → add `colour: { type: String, trim: true, maxlength: 30, default: '' }`.
2. `src/controllers/itemController.js` → add `'colour'` to `EDITABLE_FIELDS` and include it in
   the `Item.create({...})` call in `createItem`.
3. `src/routes/itemRoutes.js` → add a rule
   `body('colour').optional().trim().isLength({ max: 30 })` to `itemRules`.
4. `public/report.html` → add an input with `name="colour"`; `public/js/report.js` appends every
   form field by hand, so add `data.append('colour', …)`.
5. Show it in `public/js/item.js` inside `metaBlock`.

**c) Change the JWT lifetime.**
`.env` → `JWT_EXPIRES_IN=1h`, restart. No code change: `src/middleware/auth.js` reads it.

**d) Make search case-sensitive.**
Remove `'i'` from the `$options` in `buildItemFilter`.

**e) Let admins see who claimed an item from the items table.**
`adminController.getAllItems` → add `.populate('claimCount')` and read it in `admin.js`.

---

## 8. Demo script (5 minutes)

1. **Home page** — point out the four live counters, type "keys" to show live search, switch the
   type chips and the "Sort by" dropdown (no page reloads).
2. **Register** a new account, then **Report an item**: choose *Electronics* + *Central Library*
   and watch the amber duplicate panel appear before you submit. Submit anyway; the toast confirms
   the alert was advisory.
3. **Open the new item**, then log in as another student and submit a claim with proof text.
4. **Log in as the owner** → Dashboard → *Claims received* → Approve. Show the item flipping to
   `Claimed` and the claim flipping to `Approved`.
5. **Log in as admin** → show the statistics cards, change an item's status from the dropdown,
   and approve a pending claim.
6. **Postman** → Run the collection → show the green pass/fail summary.
7. **Security moment**: paste `<script>alert(1)</script>` into a description and show it
   rendering as text; then hit `/api/admin/stats` with a student token to show `403`.
