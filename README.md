# DriveDrop

Link-based file collection web app. Admins create collections that automatically provision folders in Google Drive and generate shareable upload links. Uploaders open the link (no login required), enter their name, and upload files directly into organized Drive folders while every upload is logged in MySQL.

## Stack

- **Backend:** Node.js 20+, Express (Vercel Serverless ready via `api/index.js`)
- **Database:** MySQL 8 (`mysql2/promise`, prepared statements, optional `DB_SSL=true`)
- **Storage:** Google Drive API v3 (OAuth2 refresh token, `drive.file` scope, direct-to-Drive chunked resumable uploads up to 100 GB)
- **Frontend:** HTML, Tailwind CSS (CDN), vanilla JavaScript

---

## Setup

### 1. Install dependencies

```bash
npm install
cp .env.example .env
```

Fill in `.env` with your MySQL credentials, `JWT_SECRET`, and Google OAuth credentials (see Step 3).

### 2. Initialize MySQL

```bash
mysql -u root -p < sql/schema.sql
```

Create your admin account:

```bash
npm run create-admin -- admin@example.com "YourStrongPassword"
```

### 3. Google Drive OAuth2 Setup

> **Important:** In Google Cloud Console → **OAuth consent screen**, set the publishing status to **Published** (In production), NOT "Testing". If left in Testing mode, refresh tokens expire after 7 days.

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable the **Google Drive API**.
3. Configure the **OAuth consent screen** (External, Published).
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

## Running

```bash
# Development
npm run dev

# Production
NODE_ENV=production npm start
```

- Admin login: `http://localhost:3000/admin-login.html`
- Admin dashboard: `http://localhost:3000/admin.html`
- Health check: `GET /health`

## Testing

```bash
npm test
```

---

## Production Deployment (VPS + PM2 + Nginx + Let's Encrypt)

1. **Environment:** Set `NODE_ENV=production`, a strong `JWT_SECRET` (32+ random chars), and `BASE_URL=https://your-domain.com` in `.env`. Production mode enforces `Secure` cookies and refuses to start if required env vars are missing.
2. **Process manager (PM2):**
   ```bash
   pm2 start src/server.js --name drivedrop
   pm2 save
   ```
3. **Nginx reverse proxy:**
   - Set `client_max_body_size` to at least your largest `max_file_mb` (e.g., `55M`).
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


develop by BM_Rifat [EMAIL_ADDRESS] bmrifat93@gmail.com
