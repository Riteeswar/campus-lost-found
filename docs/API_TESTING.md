# API test cases (Postman)

The brief asks for at least **eight** API test cases covering successful requests, invalid
input, item retrieval and updates, claim submission and unauthorized access. This table has
fourteen, all of which exist as ready-made requests in
`postman/Campus_Lost_Found.postman_collection.json`.

Run `npm run seed` first so the demo items and accounts exist.

| # | Case | Method & endpoint | Input | Expected | What it proves |
|---|---|---|---|---|---|
| 1 | Health check | `GET /api/health` | – | `200` `{ success: true }` | Server and routing are alive |
| 2 | Register success | `POST /api/auth/register` | valid name, email, password | `201` + `token` + `user` | Registration, bcrypt hashing |
| 3 | Register invalid input | `POST /api/auth/register` | `name: "A"`, `email: "not-an-email"`, `password: "123"` | `400` + `errors[]` | Server-side validation |
| 4 | Duplicate email | `POST /api/auth/register` | an email that already exists | `400` "already exists" | Unique index handling |
| 5 | Login success (student) | `POST /api/auth/login` | seed student credentials | `200` + `token` | Password verification, token signing |
| 6 | Login wrong password | `POST /api/auth/login` | correct email, wrong password | `401` "Invalid email or password." | Auth failure, no user enumeration |
| 7 | Current user | `GET /api/auth/me` | `Bearer <token>` | `200`, no `password` field | Token middleware, field projection |
| 8 | List with filters + date sort | `GET /api/items?type=Found&category=Electronics&location=Lab&sort=event_newest` | query params | `200` + `pagination` | Dynamic retrieval, filtering, sorting |
| 9 | Keyword search | `GET /api/items?q=laptop` | query param | `200` with matching items | Regex search across name/description/location |
| 10 | Invalid filter value | `GET /api/items?category=Spaceships` | bad category | `400` | Whitelist validation on filters |
| 11 | Create item | `POST /api/items` | valid JSON or multipart | `201` + `possibleDuplicates[]` | CRUD create, duplicate alert |
| 12 | Create item without token | `POST /api/items` | valid body, no header | `401` | Route protection |
| 13 | Create item invalid body | `POST /api/items` | short title, future date, bad type | `400` + field errors | Item validation rules |
| 14 | Get item by id | `GET /api/items/:id` | real id | `200` `{ item, claims, canManage }` | Retrieval + ownership flag |
| 15 | Malformed id | `GET /api/items/not-a-real-id` | – | `400` "Invalid item id" | ObjectId validation before DB access |
| 16 | Missing item | `GET /api/items/650000000000000000000000` | valid but absent id | `404` | Not-found handling |
| 17 | Update own item | `PUT /api/items/:id` | owner token, new title | `200` | CRUD update, ownership check |
| 18 | Update someone else's item | `PUT /api/items/:id` | other user's token | `403` | Authorization (not just authentication) |
| 19 | Submit claim | `POST /api/items/:id/claims` | `{ message, contact }` | `201` | Claim flow |
| 20 | Claim without token | `POST /api/items/:id/claims` | no header | `401` | Protection on nested route |
| 21 | Claim own item | `POST /api/items/:id/claims` | owner's token | `400` | Business rule enforcement |
| 22 | Approve claim | `PATCH /api/claims/:id` | `{ status: "Approved" }` | `200`, item becomes `Claimed` | Claim state machine |
| 23 | Duplicate check (custom) | `GET /api/items/duplicates?...` | title/category/location/type | `200` + scored matches | Custom feature |
| 24 | Admin statistics | `GET /api/admin/stats` | admin token | `200` + counts | Role-protected reporting |
| 25 | Admin route as student | `GET /api/admin/stats` | student token | `403` | Role-based access control |
| 26 | Admin changes item status | `PATCH /api/admin/items/:id/status` | `{ status: "Resolved" }` | `200` | Moderation |
| 27 | Delete own item | `DELETE /api/items/:id` | owner token | `200` | CRUD delete + cascade of claims |
| 28 | Unknown route | `GET /api/does-not-exist` | – | `404` JSON | Central 404 handler returns JSON |

## Evidence checklist for the submission

Take these screenshots:

1. Collection Runner summary showing all requests passing.
2. `POST /api/auth/login` → `200` with the token visible.
3. `POST /api/items` → `201` (with `possibleDuplicates` in the response body).
4. `POST /api/items` with no header → `401`.
5. `GET /api/admin/stats` with a student token → `403`.
6. `PATCH /api/claims/:id` → `200` and the item then showing `Claimed`.
7. Browser: home page, item detail with a claim, student dashboard, admin dashboard.

## Testing the browser flows by hand

| Flow | Steps | Expected |
|---|---|---|
| Register → report → view | Sign up, click "Report an item", fill the form, submit | Redirected to the new item page, item appears on the home page |
| Duplicate alert | Report a second laptop in Electronics at the Central Library | Amber "similar listings" panel appears before submitting, and a toast after |
| Claim flow | Log in as `ananya.sharma@…`, open a Found item owned by someone else, submit a claim | Claim appears as Pending on the owner's dashboard |
| Approve | Log in as the item owner, dashboard → Claims received → Approve | Claim becomes Approved, item becomes Claimed, other pending claims auto-rejected |
| Ownership guard | Try to open `/report.html?id=<someone else's item>` | Toast "You can only edit your own reports" and redirect to the dashboard |
| Admin guard | Log in as a student and open `/admin.html` | Redirected to the student dashboard |
| Search / filter / sort | Type "keys", pick a category, switch sort to "Incident date (new → old)" | Result count and cards update without a page reload |
| Logout | Click Log out, then open `/dashboard.html` | Redirected to the login page |
