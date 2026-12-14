const crypto = require('crypto');
const pool = require('../config/db');
const AppError = require('../utils/AppError');

function generateToken() {
  return crypto.randomBytes(8).toString('base64url');
}

/**
 * Resolves an upload link token to its active, non-expired collection.
 * Throws generic 404 without revealing whether token, link, collection, or expiry failed.
 * @param {string} token
 */
async function resolveActiveCollection(token) {
  const [rows] = await pool.execute(
    `SELECT c.id, c.title, c.drive_folder_id, c.create_uploader_subfolder,
            c.allowed_types, c.max_file_mb, c.max_files_per_user,
            c.expires_at, c.is_active AS collection_active,
            ul.is_active AS link_active
     FROM upload_links ul
     JOIN collections c ON c.id = ul.collection_id
     WHERE ul.token = ?
     LIMIT 1`,
    [token]
  );

  if (rows.length === 0) {
    throw new AppError('This upload link is not active', 404);
  }

  const row = rows[0];
  const isExpired = row.expires_at !== null && new Date(row.expires_at) <= new Date();

  if (!row.link_active || !row.collection_active || isExpired) {
    throw new AppError('This upload link is not active', 404);
  }

  return {
    id: row.id,
    title: row.title,
    driveFolderId: row.drive_folder_id,
    createUploaderSubfolder: Boolean(row.create_uploader_subfolder),
    allowedTypes: row.allowed_types
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
    maxFileMb: row.max_file_mb,
    maxFilesPerUser: row.max_files_per_user,
    expiresAt: row.expires_at,
  };
}

module.exports = {
  generateToken,
  resolveActiveCollection,
};
