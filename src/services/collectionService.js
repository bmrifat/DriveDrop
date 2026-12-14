const pool = require('../config/db');
const env = require('../config/env');
const driveService = require('./driveService');
const tokenService = require('./tokenService');
const slugify = require('../utils/slugify');
const AppError = require('../utils/AppError');

function normalizeAllowedTypes(input) {
  const raw = Array.isArray(input) ? input : String(input).split(',');
  const cleaned = raw
    .map((ext) => ext.trim().toLowerCase().replace(/^\./, ''))
    .filter((ext) => /^[a-z0-9]+$/.test(ext));

  if (cleaned.length === 0) {
    throw new AppError('At least one valid allowed file extension is required', 400);
  }

  return [...new Set(cleaned)];
}

function formatMysqlDatetime(isoString) {
  if (!isoString) return null;
  const date = new Date(isoString);
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function buildUploadUrl(token) {
  return `${env.BASE_URL.replace(/\/$/, '')}/u/${token}`;
}

function buildDriveFolderUrl(folderId) {
  return `https://drive.google.com/drive/folders/${folderId}`;
}

async function createCollection({
  adminId,
  title,
  allowedTypes,
  maxFileMb,
  maxFilesPerUser,
  expiresAt,
  createUploaderSubfolder,
}) {
  if (!env.DRIVE_ROOT_FOLDER_ID) {
    throw new AppError('DRIVE_ROOT_FOLDER_ID is not configured', 500);
  }

  const normalizedTypes = normalizeAllowedTypes(allowedTypes);
  const dateStr = new Date().toISOString().slice(0, 10);
  const folderName = `${slugify(title)}_${dateStr}`;

  const driveFolder = await driveService.createFolder(folderName, env.DRIVE_ROOT_FOLDER_ID);
  const token = tokenService.generateToken();
  const mysqlExpiresAt = formatMysqlDatetime(expiresAt);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [colResult] = await conn.execute(
      `INSERT INTO collections
        (admin_id, title, drive_folder_id, create_uploader_subfolder, allowed_types, max_file_mb, max_files_per_user, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        adminId,
        title,
        driveFolder.id,
        createUploaderSubfolder ? 1 : 0,
        normalizedTypes.join(','),
        maxFileMb,
        maxFilesPerUser,
        mysqlExpiresAt,
      ]
    );

    const collectionId = colResult.insertId;

    await conn.execute(
      `INSERT INTO upload_links (collection_id, token, is_active) VALUES (?, ?, 1)`,
      [collectionId, token]
    );

    await conn.commit();

    return {
      id: collectionId,
      title,
      driveFolderId: driveFolder.id,
      driveFolderUrl: buildDriveFolderUrl(driveFolder.id),
      createUploaderSubfolder: Boolean(createUploaderSubfolder),
      allowedTypes: normalizedTypes,
      maxFileMb,
      maxFilesPerUser,
      expiresAt: mysqlExpiresAt,
      isActive: true,
      token,
      uploadUrl: buildUploadUrl(token),
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function listCollections() {
  const [rows] = await pool.execute(
    `SELECT c.id, c.title, c.drive_folder_id, c.create_uploader_subfolder,
            c.allowed_types, c.max_file_mb, c.max_files_per_user,
            c.expires_at, c.is_active, c.created_at,
            ul.token,
            COUNT(u.id) AS upload_count
     FROM collections c
     LEFT JOIN upload_links ul ON ul.collection_id = c.id
     LEFT JOIN uploads u ON u.collection_id = c.id
     GROUP BY c.id, ul.id
     ORDER BY c.created_at DESC`
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    driveFolderId: row.drive_folder_id,
    driveFolderUrl: buildDriveFolderUrl(row.drive_folder_id),
    createUploaderSubfolder: Boolean(row.create_uploader_subfolder),
    allowedTypes: row.allowed_types.split(',').filter(Boolean),
    maxFileMb: row.max_file_mb,
    maxFilesPerUser: row.max_files_per_user,
    expiresAt: row.expires_at,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    token: row.token,
    uploadUrl: row.token ? buildUploadUrl(row.token) : null,
    uploadCount: Number(row.upload_count),
  }));
}

async function getCollectionUploads(collectionId, { page, limit }) {
  const [colRows] = await pool.execute(
    'SELECT id, title FROM collections WHERE id = ? LIMIT 1',
    [collectionId]
  );
  if (colRows.length === 0) {
    throw new AppError('Collection not found', 404);
  }

  const [[countRow]] = await pool.execute(
    'SELECT COUNT(*) AS total FROM uploads WHERE collection_id = ?',
    [collectionId]
  );

  const total = Number(countRow.total);
  const offset = (page - 1) * limit;

  const [uploads] = await pool.query(
    `SELECT id, uploader_name, original_name, stored_name, mime_type, size_bytes, drive_file_id, ip_address, uploaded_at
     FROM uploads
     WHERE collection_id = ?
     ORDER BY uploaded_at DESC
     LIMIT ? OFFSET ?`,
    [collectionId, Number(limit), Number(offset)]
  );

  return {
    collection: colRows[0],
    uploads: uploads.map((u) => ({
      id: u.id,
      uploaderName: u.uploader_name,
      originalName: u.original_name,
      storedName: u.stored_name,
      mimeType: u.mime_type,
      sizeBytes: Number(u.size_bytes),
      driveFileId: u.drive_file_id,
      ipAddress: u.ip_address,
      uploadedAt: u.uploaded_at,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function toggleCollection(collectionId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      'SELECT id, is_active FROM collections WHERE id = ? LIMIT 1 FOR UPDATE',
      [collectionId]
    );
    if (rows.length === 0) {
      throw new AppError('Collection not found', 404);
    }

    const nextState = rows[0].is_active ? 0 : 1;
    await conn.execute('UPDATE collections SET is_active = ? WHERE id = ?', [nextState, collectionId]);
    await conn.execute('UPDATE upload_links SET is_active = ? WHERE collection_id = ?', [
      nextState,
      collectionId,
    ]);

    await conn.commit();
    return { id: collectionId, isActive: Boolean(nextState) };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function deleteCollection(collectionId) {
  const [result] = await pool.execute('DELETE FROM collections WHERE id = ?', [collectionId]);
  if (result.affectedRows === 0) {
    throw new AppError('Collection not found', 404);
  }
  return { ok: true };
}

module.exports = {
  createCollection,
  listCollections,
  getCollectionUploads,
  toggleCollection,
  deleteCollection,
};
