# API testing with Postman

The brief asks for at least **eight** API test cases covering successful requests, invalid input,
item retrieval and updates, claim submission and unauthorized access. The collection in
`postman/Campus_Lost_Found.postman_collection.json` has **41 requests with 92 assertions**, all of
which run in order without manual setup.

---

## 1. Run it in two ways

### A. Postman desktop app (what the submission asks for)

1. `npm start` — server on <http://localhost:5000>
2. `npm run seed` — creates the demo users, 14 items and 4 claims
3. Postman → **Import** → `postman/Campus_Lost_Found.postman_collection.json`
4. Select the collection → **Run** → **Run Campus Lost & Found Portal API**
5. Every request should show green. Screenshot the summary.

### B. Terminal, one command (produces a shareable HTML report)

```bash
npm install          # installs newman + htmlextra (dev dependencies)
npm start            # in one terminal
npm run test:api     # in another
```

That runs all 41 requests and writes **`postman/api-test-report.html`** — open it in a browser,
it lists every request, its status, timing and each assertion. It is a clean, printable evidence
artifact for the report.

Against the deployed site instead of localhost:

```bash
npx newman run postman/Campus_Lost_Found.postman_collection.json \
  --env-var baseUrl=https://campus-lost-found-5won.onrender.com \
  --reporters cli,htmlextra \
  --reporter-htmlextra-export postman/api-test-report.html
```

> If the free Render instance was asleep, the first request can take 30–60 seconds. Warm it up by
> opening the site in a browser first.

---

## 2. What the run covers

Requests 04–06 log in three different users and save their tokens, so everything after them is
already authenticated. Request 21 has the **second** student create an item, which gives requests
22–31 a real item owned by someone else to test the ownership and claim rules against.

| # | Request | Expected | Proves |
|---|---|---|---|
| 01 | Health check | 200 | Server reachable |
| 02 | Register new student | 201 | Registration, bcrypt hashing, no password in response |
| 03 | Register with invalid input | 400 | Server-side validation with field errors |
| 04 | Login (student) | 200 | Password verification, token issued |
| 05 | Login (second student) | 200 | Second account for ownership tests |
| 06 | Login (admin) | 200 | Role returned in the payload |
| 07 | Login with wrong password | 401 | Auth failure, no user enumeration |
| 08 | Get current user | 200 | Token middleware, password projected out |
| 09 | No token at all | 401 | Route protection |
| 10 | List items: type + category + building + date sort | 200 | Dynamic retrieval, filtering, sorting |
| 11 | Keyword search `q=laptop` | 200 | Regex search across name/description/location |
| 12 | Invalid category filter | 400 | Whitelist validation on filters |
| 13 | Items metadata | 200 | Dropdown data and per-category counts |
| 14 | Create item | 201 | CRUD create + `possibleDuplicates` |
| 15 | Create item without token | 401 | Unauthorized write blocked |
| 16 | Create item with invalid body | 400 | Six field-level errors in one response |
| 17 | Get item by id | 200 | Retrieval, `canManage`, claims for the owner |
| 18 | Malformed id | 400 | ObjectId validated before any DB call |
| 19 | Missing item | 404 | Not-found handling |
| 20 | Update own item | 200 | CRUD update by the owner |
| 21 | Second student creates an item | 201 | Item owned by another user |
| 22 | Update someone else's item | 403 | **Authorization**, not just authentication |
| 23 | Submit a claim | 201 | Claim flow with proof text |
| 24 | Claim without token | 401 | Nested route protection |
| 25 | Claim your own item | 400 | Business rule |
| 26 | Duplicate claim | 400 | Unique `{item, claimant}` index |
| 27 | My claims | 200 | Claimant's own view |
| 28 | Claims received | 200 | Owner's view |
| 29 | Another user reads claims | 403 | Claims are private to owner/admin |
| 30 | Approve the claim (admin) | 200 | Approve/reject flow |
| 31 | Item is now `Claimed` | 200 | Decision propagates to item status |
| 32 | Re-review a decided claim | 400 | Claim state machine |
| 33 | Duplicate check | 200 | **Custom feature** |
| 34 | Admin statistics | 200 | Dashboard counters |
| 35 | Admin route as a student | 403 | Role-based access control |
| 36 | Admin lists all items | 200 | Moderation view |
| 37 | Admin changes item status | 200 | Status management |
| 38 | Admin lists all claims | 200 | Claim queue |
| 39 | Delete own item | 200 | CRUD delete + cascade |
| 40 | Deleted item is gone | 404 | Delete really happened |
| 41 | Unknown route | 404 | Central JSON 404 handler |

---

## 3. Screenshots to take for the submission

The brief needs evidence of success cases, invalid input, CRUD, the claim flow and
unauthorized/forbidden access. These eight requests cover all of it — in Postman, open the
request, send it, and screenshot the response panel with the status code visible:

1. **02** — `201 Created` with a token (success)
2. **03** — `400` with the `errors` array (invalid input)
3. **14** — `201` on create, showing `possibleDuplicates` (CRUD create + custom feature)
4. **17** — `200` item detail with `canManage: true` (retrieval)
5. **22** — `403` "You can only edit your own reports" (forbidden)
6. **23** — `201` claim submitted (claim flow)
7. **30** — `200` claim approved (review flow)
8. **35** — `403` "Admin access required" (role protection)

Plus two collection-level shots:

9. The **Collection Runner summary** (41 requests, 0 failures).
10. `postman/api-test-report.html` open in a browser (the HTML report).

## 4. Manual browser checks (worth one screenshot each)

| Flow | Steps | Expected |
|---|---|---|
| Duplicate alert | Report a second laptop in *Electronics* at the *Central Library* | Amber "similar listings" panel appears before submitting, and a toast after |
| Claim → approve | Claim a Found item as one student, approve it as the owner | Claim becomes Approved, item becomes Claimed, competing claims auto-rejected |
| Ownership guard | Open `/report.html?id=<someone else's item>` | Toast "You can only edit your own reports" and redirect to the dashboard |
| Admin guard | Log in as a student, open `/admin.html` | Redirected to the student dashboard |
| Search / filter / sort | Type "keys", pick a category, switch sort to "Incident date (new → old)" | Cards update without a page reload, URL updates |

---

## 5. If a request fails

| Symptom | Cause |
|---|---|
| `04/05/06` return 401 | `npm run seed` was never run, or the account already existed with a different password (the seed prints `= user exists` and never overwrites it). Fix: `npm run set-password -- <email> Student@123` |
| `14` returns 401 | Token variables are empty because an earlier login failed; run the collection from the top, not from request 14 |
| `23` returns 400 "already submitted" | The collection was run twice against the same database — the item from run 1 still has your claim. Use `npm run seed:fresh` and run again, or point at a fresh database |
| `31` shows `Open` instead of `Claimed` | Request 30 was skipped or failed, so no claim was approved |
| Everything times out on the deployed URL | Free Render instance asleep — open the site in a browser first |
