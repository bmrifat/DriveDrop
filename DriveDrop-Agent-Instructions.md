# DriveDrop — Agent Build Instructions

> **Read this whole file first, then build in the exact order of Section 11.**
> Do not skip steps. After each step, run its acceptance check before moving on.
> If something is ambiguous, choose the simplest production-safe option and note it in `DECISIONS.md`. Do not stop to ask unless blocked.

---

## 1. Goal

Build **DriveDrop**: a link-based file collection web app.

- The **admin** creates a *Collection* (e.g. "Batch 93 Photos"). The system **automatically creates a folder in the admin's Google Drive** and generates a public upload link.
- **Uploaders** open the link (no login), enter their name, upload files.
- Files are stored **only in the admin's Google Drive**, organized in folders. Uploaders never see Drive.
- Every upload is logged in MySQL.

This is a **production-grade** app, not a demo. Prioritize security, clean structure, error handling, and maintainability.

## 2. Stack (fixed, do not change)

| Layer | Tech |
|---|---|
| Frontend | HTML + Tailwind CSS (CDN is fine for MVP) + vanilla JavaScript (fetch, async/await) |
| Backend | Node.js 20+, Express |
| Database | MySQL 8 (`mysql2/promise`, prepared statements only) |
| Storage | Google Drive API v3 via **OAuth2 refresh token** (NOT a service account) |

**Dependencies:** `express googleapis mysql2 multer bcrypt jsonwebtoken cookie-parser helmet express-rate-limit dotenv zod file-type@16`
(`file-type@16` is the last CommonJS version. Dev: `nodemon`, `jest`, `supertest`.)

## 3. Critical Google Drive rules

1. **Never use a Service Account.** Personal Drive + service account = no storage quota = uploads fail.
2. Use OAuth2 with scope `https://www.googleapis.com/auth/drive.file` only.
3. With this scope the app can only access files/folders **it created**. Therefore the root folder `DriveDrop` **must be created by the app** via the bootstrap script (Step 1), not manually.
4. Store `GOOGLE_REFRESH_TOKEN` and `DRIVE_ROOT_FOLDER_ID` in `.env`. Never expose them to the frontend or commit them.
5. Remind the owner in README: OAuth consent screen must be **Published** (not "Testing"), or the refresh token expires in 7 days.

## 4. Drive folder structure (core feature)

```
My Drive/
└── DriveDrop/                        ← root (created once by bootstrap)
    └── <slug(title)>_<YYYY-MM-DD>/   ← collection folder (auto on collection create)
        └── <Sanitized_Uploader_Name>/← uploader sub-folder (auto on first upload, optional per collection)
            └── <timestamp>_<random>.<ext>
```

Rules:
- Collection folder name: `slugify(title)` + `_` + date. Create under `DRIVE_ROOT_FOLDER_ID`.
- Uploader sub-folder only if `collections.create_uploader_subfolder = true`; otherwise upload directly into the collection folder.
- **Never search Drive by name to find folders.** Always use folder IDs stored in MySQL.
- Uploader sub-folder lookup: check `uploader_folders` table → reuse ID, else create + insert. Handle race conditions (unique key `(collection_id, uploader_name)`; on duplicate-key error, re-select).
- Stored file name is always generated (`${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`). Original name stays in DB only.

## 5. Project structure (create exactly this)

```
drivedrop/
├── src/
│   ├── app.js
│   ├── server.js
│   ├── config/        env.js, db.js
│   ├── routes/        public.routes.js, admin.routes.js
│   ├── controllers/   public.controller.js, admin.controller.js
│   ├── services/
│   │   ├── driveService.js        ← ONLY file that talks to Google Drive
│   │   ├── collectionService.js
│   │   ├── uploadService.js
│   │   └── tokenService.js
│   ├── middleware/    adminAuth.js, rateLimit.js, validateUpload.js, errorHandler.js
│   ├── utils/         slugify.js, sanitize.js, AppError.js
│   └── validators/    schemas.js (zod)
├── scripts/
│   ├── get-refresh-token.js       ← one-time OAuth helper
│   ├── bootstrap-drive.js         ← creates DriveDrop root folder, prints its ID
│   └── create-admin.js            ← seeds admin (email + password from CLI args)
├── sql/schema.sql
├── public/
│   ├── upload.html   (+ js/upload.js)
│   ├── admin-login.html
│   ├── admin.html    (+ js/admin.js)
│   └── css/ (optional custom)
├── tests/
├── .env.example
├── .gitignore         (must include .env, node_modules, tmp/)
├── README.md
└── DECISIONS.md
```

Architecture rules: routes → controllers → services. Controllers contain no business logic. **Only `driveService.js` imports `googleapis`** (so storage can be swapped to S3/R2 later). All errors go through `errorHandler.js` with consistent JSON `{ "error": "message" }`. Never leak stack traces in production.

## 6. Database schema (`sql/schema.sql`)

```sql
CREATE DATABASE IF NOT EXISTS drivedrop CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE drivedrop;

CREATE TABLE admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE collections (
  id INT AUTO_INCREMENT PRIMARY KEY,
  admin_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  drive_folder_id VARCHAR(100) NOT NULL,
  create_uploader_subfolder BOOLEAN NOT NULL DEFAULT TRUE,
  allowed_types VARCHAR(255) NOT NULL DEFAULT 'jpg,jpeg,png,webp,pdf',
  max_file_mb INT NOT NULL DEFAULT 10,
  max_files_per_user INT NOT NULL DEFAULT 10,
  expires_at DATETIME NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (admin_id) REFERENCES admins(id)
);

CREATE TABLE upload_links (
  id INT AUTO_INCREMENT PRIMARY KEY,
  collection_id INT NOT NULL,
  token VARCHAR(32) NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE
);

CREATE TABLE uploader_folders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  collection_id INT NOT NULL,
  uploader_name VARCHAR(100) NOT NULL,
  drive_folder_id VARCHAR(100) NOT NULL,
  UNIQUE KEY uq_collection_name (collection_id, uploader_name),
  FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE
);

CREATE TABLE uploads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  collection_id INT NOT NULL,
  uploader_name VARCHAR(100) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100),
  size_bytes BIGINT,
  drive_file_id VARCHAR(100) NOT NULL,
  ip_address VARCHAR(45),
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
  INDEX idx_collection (collection_id),
  INDEX idx_uploader (collection_id, uploader_name)
);
```

## 7. API contract

**Public**

| Method | Route | Behavior |
|---|---|---|
| GET | `/u/:token` | Serves `upload.html` |
| GET | `/api/link/:token` | Returns `{ title, allowedTypes[], maxFileMb, maxFilesPerUser, askName }`. 404 if token invalid, link inactive, collection inactive, or expired. |
| POST | `/api/upload/:token` | `multipart/form-data`: `name` (text), `file` (single file). One file per request (client loops for multiple). Returns `{ ok: true, fileName }`. |

**Admin** (all require valid JWT in `httpOnly`, `Secure`, `SameSite=Strict` cookie, except login)

| Method | Route | Behavior |
|---|---|---|
| POST | `/api/admin/login` | `{email, password}` → sets cookie. Rate-limited (5/15min/IP). |
| POST | `/api/admin/logout` | Clears cookie |
| POST | `/api/admin/collections` | Body: `{title, allowedTypes, maxFileMb, maxFilesPerUser, expiresAt?, createUploaderSubfolder}` → creates Drive folder, DB row, token link. Returns collection + `uploadUrl` (`BASE_URL/u/<token>`). |
| GET | `/api/admin/collections` | List with upload counts + `driveFolderUrl` (`https://drive.google.com/drive/folders/<id>`) |
| GET | `/api/admin/collections/:id/uploads` | Paginated uploads (`?page=&limit=`) |
| PATCH | `/api/admin/collections/:id/toggle` | Activate/deactivate collection and link |
| DELETE | `/api/admin/collections/:id` | Deletes DB rows only. **Never delete Drive files.** |

Validate every body/query/param with **zod**.

## 8. Upload pipeline (`POST /api/upload/:token`) — exact order

1. Rate limit: 30 requests / 10 min / IP.
2. Resolve token → collection. Reject if inactive/expired (`404` generic message; do not reveal which).
3. Parse multipart with **multer disk storage** into `./tmp` with `limits.fileSize = max_file_mb` and `files: 1`.
4. Validate `name`: 2–60 chars, trimmed. Sanitize for folder use (see Section 9).
5. Validate extension against `allowed_types` whitelist.
6. **Verify real type with magic bytes** (`file-type`) and ensure it matches an allowed MIME. Reject mismatches.
7. Enforce `max_files_per_user`: `COUNT(*)` from `uploads` by `(collection_id, uploader_name)`.
8. Resolve target folder (collection folder or uploader sub-folder per Section 4).
9. Stream the temp file to Drive via `driveService.uploadFile`.
10. Insert row into `uploads` (with `drive_file_id`, IP).
11. **Always delete the temp file** in a `finally` block (success or failure).
12. Return `{ ok: true }`.

If Drive fails: return `502` with a friendly message, log the real error server-side, do not insert a DB row.
Retry Drive calls once on transient errors (429/5xx) with short backoff.

## 9. Security requirements (all mandatory)

- Tokens: `crypto.randomBytes(8).toString('base64url')` (≥ 8 chars, unguessable).
- `sanitize(name)`: remove `/ \ . : * ? " < > |` and control characters, collapse whitespace to `_`, max 60 chars, never empty (fallback `Unknown`). This prevents path/injection tricks in folder names.
- Passwords: `bcrypt` (cost 12). JWT expiry 8h, secret from env.
- `helmet()` enabled. CORS: disabled by default (same-origin app).
- Prepared statements everywhere. No string-concatenated SQL.
- Frontend must escape all user-provided text (use `textContent`, never `innerHTML` with user data) to prevent XSS.
- `trust proxy` set correctly so rate limiting sees real client IPs behind Nginx.
- `.env` never committed. Log no secrets.
- Production: refuse to start if required env vars are missing (validate in `config/env.js`).

## 10. Frontend requirements

**Upload page (`/u/:token`)** — mobile-first, clean, minimal:
- Header: collection title. Subtext: allowed types + max size.
- Name input (required).
- Drag & drop zone + file picker (`multiple`), image thumbnail previews.
- Client-side checks (type/size) before upload, but server remains the authority.
- Upload files **sequentially**, one request per file, with per-file progress bar (use `XMLHttpRequest` for progress events).
- Per-file states: pending / uploading / success ✅ / failed ❌ (with retry button).
- Invalid/expired link → friendly "This link is not active" screen.
- Bangla-friendly: set `lang` appropriately and use a font stack that renders Bangla (e.g. Noto Sans Bengali).

**Admin pages:**
- `admin-login.html`: email + password.
- `admin.html`: "New Collection" form; collections table with: title, upload count, status toggle, **Copy Link** button, **Open in Drive** button, "View uploads" (modal/table with name, file, size, time).
- Loading, empty, and error states everywhere. Responsive.

## 11. Build order with acceptance checks

| Step | Task | Acceptance check |
|---|---|---|
| 1 | Init project, `.env.example`, `scripts/get-refresh-token.js`, `scripts/bootstrap-drive.js`, `driveService.js` (`createFolder`, `uploadFile`) | Script creates `DriveDrop` folder and uploads a test file; it appears in Drive. Print `DRIVE_ROOT_FOLDER_ID`. |
| 2 | `sql/schema.sql`, `config/db.js`, `scripts/create-admin.js` | Schema imports cleanly; admin row exists with hashed password. |
| 3 | Express app skeleton, `errorHandler`, `AppError`, env validation, helmet | `GET /health` returns 200; bad env fails fast. |
| 4 | Admin auth (login/logout, `adminAuth` middleware, rate limit) | Wrong password → 401; protected route without cookie → 401. |
| 5 | Create collection endpoint (Drive folder + DB + token) | New collection shows a real folder inside `DriveDrop/` in Drive; response has `uploadUrl`. |
| 6 | `GET /api/link/:token` + public upload API per Section 8 | `curl` upload lands in correct Drive folder; DB row inserted; temp file deleted. |
| 7 | Uploader sub-folder logic + race-safe handling | Two uploads with same name → one folder. Two concurrent first uploads → still one folder. |
| 8 | Validation hardening (magic bytes, limits, sanitize) | Renamed `.exe`→`.jpg` rejected; oversize rejected; `../../x` name sanitized. |
| 9 | Upload page UI | Works on a phone-width viewport; progress, retry, errors OK. |
| 10 | Admin dashboard UI + remaining admin endpoints | Create, copy link, toggle, view uploads, open in Drive all work. |
| 11 | Tests (Jest + Supertest): token validation, sanitize, extension/MIME rules, limit enforcement; mock `driveService` | `npm test` passes. |
| 12 | README (setup, OAuth steps, env, run, deploy) + `DECISIONS.md` | A new dev can run it from README alone. |

## 12. `.env.example`

```env
PORT=3000
NODE_ENV=development
BASE_URL=http://localhost:3000

DB_HOST=localhost
DB_USER=root
DB_PASS=
DB_NAME=drivedrop

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3000/oauth2callback
GOOGLE_REFRESH_TOKEN=
DRIVE_ROOT_FOLDER_ID=

JWT_SECRET=change_me_long_random
```

## 13. Deployment notes (put in README)

- VPS + PM2 + Nginx reverse proxy + Let's Encrypt SSL.
- Nginx: set `client_max_body_size` ≥ largest `max_file_mb`, and `proxy_set_header X-Forwarded-For`.
- Daily MySQL dump backup. Uptime monitoring.
- `NODE_ENV=production`, cookies `Secure`.

## 14. Out of scope for MVP (leave clean extension points, do NOT build)

Resumable direct-to-Drive upload for 50MB+ files, ZIP download, notifications, link passwords, QR codes, image compression, multi-admin UI.

## 15. Definition of Done

- [ ] All 12 steps pass their acceptance checks
- [ ] Creating a collection creates a real, organized folder in Drive
- [ ] Uploader sub-folders work and never duplicate
- [ ] Only `driveService.js` imports `googleapis`
- [ ] No secrets in code or Git history
- [ ] All Section 9 security items implemented
- [ ] `npm test` passes; README is complete
- [ ] Final message to owner summarizes: how to run, how to get the OAuth token, and any decisions made

## 16. Working rules for the agent

- Build in order. One step at a time. Verify each before continuing.
- Keep code simple and readable. No over-engineering, no unused abstractions.
- Prefer small, focused files. Comment only where the *why* isn't obvious.
- Never hardcode secrets. Never delete user files from Drive.
- If a requirement conflicts with reality (API change, package issue), pick the closest safe alternative and log it in `DECISIONS.md`.
