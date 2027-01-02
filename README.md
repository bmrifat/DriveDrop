# DriveDrop

Link-based file collection web app. Admins create collections that automatically provision folders in Google Drive and generate shareable upload links. Uploaders open the link (no login required), enter their name, and upload files or entire folders directly into organized Google Drive folders while every upload is logged in MySQL.

## Features

- **Direct-to-Drive Chunked Resumable Uploads:** Browser uploads in 16 MB chunks directly to Google Drive (supports 50–60 GB+ files up to 100 GB, even when hosted on Vercel) with live speed (`MB/s`), `ETA`, retry/resume, and tab-close protection.
- **Folder & Multi-File Upload:** Drag & drop folders or click **Choose Folder** / file picker with image thumbnail previews.
- **Magic-Byte & Limit Enforcement:** Verifies file extensions and magic bytes (`file-type`), enforces per-user file limits, and sanitizes uploader folder names.
- **Admin Dashboard:** Create collections, one-click copy link, QR code modal, pause/activate links, view paginated uploads with search/filter and **Export CSV**, and open folders directly in Drive.
- **Bangla-Ready UI:** Uses `Inter` + `Noto Sans Bengali` font stack.

## Stack

- **Backend:** Node.js 20+, Express (Vercel Serverless ready via `api/index.js`)
- **Database:** MySQL 8 (`mysql2/promise`, prepared statements, optional `DB_SSL=true`)
- **Storage:** Google Drive API v3 (OAuth2 refresh token, `drive.file` scope)
- **Frontend:** HTML, Tailwind CSS (CDN), vanilla JavaScript

---

## Local Setup

### 1. Install dependencies & configure `.env`

```bash
npm install
cp .env.example .env
```

Fill in `.env` with your MySQL credentials, `JWT_SECRET`, and Google OAuth credentials (see Step 3).

### 2. Initialize MySQL

Import `sql/schema.sql` into MySQL 8:

```bash
# macOS / Linux
mysql -u root -p < sql/schema.sql

# Windows PowerShell
Get-Content sql/schema.sql | mysql -u root -p
```

Create an admin account:

```bash
npm run create-admin -- admin@example.com "YourStrongPassword"
```

### 3. Google Drive OAuth2 Setup

> **Important:** In Google Cloud Console → **OAuth consent screen**, set the publishing status to **Published** (In production), NOT "Testing". If left in Testing mode, refresh tokens expire after 7 days.

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable the **Google Drive API**.
3. Configure the **OAuth consent screen** (External, **Published**).
4. Create **OAuth 2.0 Client ID** credentials (Web application):
   - Authorized redirect URI: `http://localhost:3000/oauth2callback` (must match `GOOGLE_REDIRECT_URI` in `.env`).
5. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to `.env`.
6. Generate your refresh token:
   ```bash
   npm run get-refresh-token
   ```
   Open the printed URL in your browser, authorize the `drive.file` scope, and copy `GOOGLE_REFRESH_TOKEN` into `.env`.
7. Create the root `DriveDrop` folder in your Drive (required because `drive.file` only accesses folders created by the app):
   ```bash
   npm run bootstrap-drive
   ```
   Copy the printed `DRIVE_ROOT_FOLDER_ID` into `.env`.

---

## Running Locally

```bash
# Development (auto-restart)
npm run dev

# Production
NODE_ENV=production npm start
```

- Admin login: `http://localhost:3000/admin-login.html`
- Admin dashboard: `http://localhost:3000/admin.html`
- Upload link: `http://localhost:3000/u/<token>`
- Health check: `GET /health`

## Testing

```bash
npm test
```

## API Endpoints

- **Public:** `GET /health`, `GET /u/:token`, `GET /api/link/:token`, `POST /api/upload/:token`, `POST /api/upload/:token/init`, `POST /api/upload/:token/complete`
- **Admin:** `POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/collections`, `POST /api/admin/collections`, `GET /api/admin/collections/:id/uploads`, `PATCH /api/admin/collections/:id/toggle`, `DELETE /api/admin/collections/:id`

## Security

- Admin sessions use `httpOnly`, `SameSite=Strict` JWT cookies (`Secure` in production).
- Rate limiting protects login (`5/15m/IP`) and upload endpoints (`30/10m/IP`).
- Extension + magic-byte checks (`file-type`), prepared MySQL statements, Helmet CSP, and `robots.txt` (`Disallow: /`) are enabled by default.

---

## Deploying to Vercel

1. **Cloud MySQL:** Create a MySQL 8 database (e.g. Aiven or TiDB Cloud), import `sql/schema.sql`, and run `npm run create-admin` against it.
2. **Import Repo:** Import `bmrifat/DriveDrop` in Vercel (`vercel.json` + `api/index.js` are preconfigured).
3. **Environment Variables:** Set in Vercel Project Settings:
   - `NODE_ENV=production`
   - `BASE_URL=https://your-app.vercel.app`
   - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME`, `DB_SSL=true`
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_REFRESH_TOKEN`, `DRIVE_ROOT_FOLDER_ID`
   - `JWT_SECRET` (32+ random characters)
4. **Deploy:** Large files (50–60 GB+) upload directly from the browser to Google Drive via chunked resumable sessions, bypassing Vercel's 4.5 MB function payload limit.

---

## Production Deployment (VPS + PM2 + Nginx + Let's Encrypt)

1. **Environment:** Set `NODE_ENV=production`, a strong `JWT_SECRET` (32+ random chars), and `BASE_URL=https://your-domain.com` in `.env`. Production mode enforces `Secure` cookies and refuses to start if required env vars are missing.
2. **Process manager (PM2):**
   ```bash
   pm2 start src/server.js --name drivedrop
   pm2 save
   ```
3. **Nginx reverse proxy:**
   - Set `client_max_body_size` to at least your largest direct upload size if using `/api/upload/:token`.
   - Forward real client IPs so rate limiting works properly (`app.set('trust proxy', 1)` is enabled):
     ```nginx
     location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
     ```
4. **SSL:** Provision TLS with Certbot / Let's Encrypt (`certbot --nginx`).
5. **Backups & Monitoring:** Schedule a daily `mysqldump` cron job for the `drivedrop` database and monitor `GET /health`.
