# DriveDrop — Architectural & Implementation Decisions

1. **CommonJS (`require` / `module.exports`)**: Used CommonJS across `src/` and `scripts/` to match `file-type@16` (the last CommonJS version specified in the stack) and standard Jest/Supertest compatibility without ESM experimental flags.
2. **Drive Client Initialization**: `src/services/driveService.js` lazily creates the OAuth2/Drive client on first call so that `app.js` can be imported in tests (with `driveService` mocked) without requiring live Google OAuth credentials.
3. **Transient Retry in `driveService`**: `withRetry` retries once after 500ms on HTTP 429 / 5xx responses or transient socket errors (`ECONNRESET`, `ETIMEDOUT`, `EAI_AGAIN`). Stream creation for `uploadFile` happens inside the retryable operation so retries use a fresh `fs.ReadStream`.
4. **Uploader Name Sanitization**: `sanitize(name)` strips `/ \ . : * ? " < > |` and ASCII control characters (`\x00-\x1f\x7f`), trims, collapses whitespace to `_`, truncates to 60 characters, and falls back to `Unknown` if empty.
5. **Admin Cookie `Secure` Flag**: Set `secure: env.NODE_ENV === 'production'` on the `admin_token` cookie so local HTTP development (`http://localhost:3000`) works while production enforces HTTPS-only cookies.
6. **Delete Collection Behavior**: `DELETE /api/admin/collections/:id` deletes only the MySQL `collections` row (cascading to `upload_links`, `uploader_folders`, `uploads`), never touching Google Drive files or folders.
