# DriveDrop — Project Status & Checklist

## 1. Completed Work (যা যা সম্পন্ন হয়েছে)

- **Backend & Security:**
  - Node.js + Express app (`src/app.js`, `src/server.js`) with `helmet` CSP, `trust proxy`, `cookie-parser`, and centralized `errorHandler.js`.
  - Zod request/env validation (`src/validators/schemas.js`, `src/config/env.js`).
  - Admin JWT authentication in `httpOnly`, `SameSite=Strict` cookies (`src/middleware/adminAuth.js`) and `bcrypt` password hashing.
  - Rate limiting on login (`5/15m/IP`) and uploads (`30/10m/IP`).
- **Database (MySQL 8):**
  - Schema (`sql/schema.sql`) with `admins`, `collections`, `upload_links`, `uploader_folders`, and `uploads`.
  - Prepared statements via `mysql2/promise` (`src/config/db.js`) with `DB_PORT` and `DB_SSL` support for Cloud MySQL.
  - Race-safe uploader subfolder lookup/creation (`uq_collection_name`).
- **Google Drive & Large File Uploads:**
  - OAuth2 `drive.file` integration isolated in `src/services/driveService.js` with transient retry.
  - Setup scripts: `scripts/get-refresh-token.js`, `scripts/bootstrap-drive.js`, `scripts/create-admin.js`.
  - Direct-to-Drive 16 MB chunked resumable upload (`/api/upload/:token/init` + `/complete`) supporting up to 100 GB (60 GB+ tested via unit/API mocks) without hitting Vercel's 4.5 MB payload limit.
  - Magic-byte verification (`file-type@16`) and uploader name sanitization (`src/utils/sanitize.js`).
- **Frontend UI:**
  - Mobile-first Upload Page (`public/upload.html`, `public/js/upload.js`): `Noto Sans Bengali` font support, file & folder drag-and-drop / picker, duplicate skipping, live speed (`MB/s`) & ETA, retry/resume, batch retry/clear, batch summary, and tab-close warning.
  - Admin Dashboard (`public/admin.html`, `public/js/admin.js`, `public/admin-login.html`): streamlined collection creation (`100 MB`–`100 GB`), collection search filter, password visibility toggle on login, QR code modal, uploads viewer with search/filter & CSV export, status toggle, and safe DB-only delete.
- **Deployment, Docs & Tests:**
  - Vercel serverless entry (`api/index.js`, `vercel.json`) with `os.tmpdir()` fallback.
  - `README.md`, `DECISIONS.md`, `.env.example`, `.editorconfig`, `.nvmrc`.
  - Jest + Supertest suite: **9 test suites, 40 tests passing** (`npm test`).

---

## 2. Remaining Steps (যা যা বাকি আছে)

- [ ] **Google Cloud OAuth2 Setup:** Create OAuth Client ID (`Web application`), publish the OAuth consent screen, and add `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` to `.env`.
- [ ] **Generate Drive Credentials:** Run `npm run get-refresh-token` and `npm run bootstrap-drive`, then save `GOOGLE_REFRESH_TOKEN` and `DRIVE_ROOT_FOLDER_ID` in `.env`.
- [ ] **Production Admin Account:** Replace the temporary local admin (`admin@drivedrop.local`) with a strong production email/password via `npm run create-admin`.
- [ ] **Vercel + Cloud MySQL Deployment:** Create a Cloud MySQL 8 database (e.g. TiDB Cloud / Aiven), import `sql/schema.sql`, set all environment variables in Vercel (`DB_SSL=true`, `NODE_ENV=production`, `BASE_URL`, `JWT_SECRET`, `GOOGLE_*`), and deploy.
- [ ] **End-to-End Live Test:** Create a test collection and verify a real file upload lands in Google Drive under `DriveDrop/<collection>/<uploader>/`.

---

## 3. Optional Future Enhancements (পরবর্তীতে চাইলে যোগ করা যাবে)

- Telegram / Email notification when a new upload completes.
- Optional PIN / password protection per collection link.
- Custom instruction note shown to uploaders on `/u/:token`.
