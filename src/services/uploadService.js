const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const FileType = require('file-type');
const pool = require('../config/db');
const env = require('../config/env');
const driveService = require('./driveService');
const sanitize = require('../utils/sanitize');
const AppError = require('../utils/AppError');

const EXT_TO_MIMES = {
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
  webp: ['image/webp'],
  gif: ['image/gif'],
  heic: ['image/heic', 'image/heif'],
  pdf: ['application/pdf'],
  mp4: ['video/mp4'],
  mov: ['video/quicktime'],
  mkv: ['video/x-matroska'],
  avi: ['video/x-msvideo'],
  webm: ['video/webm'],
  mp3: ['audio/mpeg'],
  wav: ['audio/wav', 'audio/vnd.wave'],
  zip: ['application/zip', 'application/x-zip-compressed'],
  rar: ['application/x-rar-compressed', 'application/vnd.rar'],
  '7z': ['application/x-7z-compressed'],
  gz: ['application/gzip'],
  tar: ['application/x-tar'],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
  ],
  xlsx: [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip',
  ],
  pptx: [
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
  ],
};

const TEXT_EXTENSIONS = new Set(['txt', 'csv']);

function getExtension(filename) {
  const parts = String(filename || '').split('.');
  if (parts.length < 2) return '';
  return parts.pop().trim().toLowerCase();
}

function assertAllowedExtensionAndMime(originalName, allowedTypes, detected) {
  const ext = getExtension(originalName);
  if (!ext || !allowedTypes.includes(ext)) {
    throw new AppError(`File type ".${ext || 'unknown'}" is not allowed`, 400);
  }

  if (TEXT_EXTENSIONS.has(ext)) {
    if (detected) {
      throw new AppError('File content does not match its extension', 400);
    }
    return { ext, mimeType: ext === 'csv' ? 'text/csv' : 'text/plain' };
  }

  const expectedMimes = EXT_TO_MIMES[ext];
  if (!detected || !expectedMimes || !expectedMimes.includes(detected.mime)) {
    throw new AppError('File content does not match its extension', 400);
  }

  return { ext, mimeType: detected.mime };
}

async function validateFileType(filePath, originalName, allowedTypes) {
  const detected = await FileType.fromFile(filePath);
  return assertAllowedExtensionAndMime(originalName, allowedTypes, detected);
}

async function validateFileBuffer(headerBuffer, originalName, allowedTypes) {
  const detected = headerBuffer.length > 0 ? await FileType.fromBuffer(headerBuffer) : undefined;
  return assertAllowedExtensionAndMime(originalName, allowedTypes, detected);
}

async function resolveTargetFolder(collection, sanitizedUploaderName) {
  if (!collection.createUploaderSubfolder) {
    return collection.driveFolderId;
  }

  const [existing] = await pool.execute(
    'SELECT drive_folder_id FROM uploader_folders WHERE collection_id = ? AND uploader_name = ? LIMIT 1',
    [collection.id, sanitizedUploaderName]
  );

  if (existing.length > 0) {
    return existing[0].drive_folder_id;
  }

  const created = await driveService.createFolder(sanitizedUploaderName, collection.driveFolderId);

  try {
    await pool.execute(
      'INSERT INTO uploader_folders (collection_id, uploader_name, drive_folder_id) VALUES (?, ?, ?)',
      [collection.id, sanitizedUploaderName, created.id]
    );
    return created.id;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      const [winner] = await pool.execute(
        'SELECT drive_folder_id FROM uploader_folders WHERE collection_id = ? AND uploader_name = ? LIMIT 1',
        [collection.id, sanitizedUploaderName]
      );
      if (winner.length > 0) {
        return winner[0].drive_folder_id;
      }
    }
    throw err;
  }
}

async function processUpload({ collection, rawName, file, ipAddress }) {
  if (!file) {
    throw new AppError('No file uploaded', 400);
  }

  const trimmedName = String(rawName || '').trim();
  if (trimmedName.length < 2 || trimmedName.length > 60) {
    throw new AppError('Uploader name must be between 2 and 60 characters', 400);
  }

  const uploaderName = sanitize(trimmedName);
  const { ext, mimeType } = await validateFileType(
    file.path,
    file.originalname,
    collection.allowedTypes
  );

  const [[countRow]] = await pool.execute(
    'SELECT COUNT(*) AS count FROM uploads WHERE collection_id = ? AND uploader_name = ?',
    [collection.id, uploaderName]
  );

  if (Number(countRow.count) >= collection.maxFilesPerUser) {
    throw new AppError(
      `Upload limit reached (${collection.maxFilesPerUser} files max per person)`,
      400
    );
  }

  let targetFolderId;
  try {
    targetFolderId = await resolveTargetFolder(collection, uploaderName);
  } catch (err) {
    console.error('[Drive Folder Error]', err.message);
    throw new AppError('Failed to prepare upload folder in Drive. Please try again.', 502);
  }

  const storedName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;

  let driveFile;
  try {
    driveFile = await driveService.uploadFile({
      filePath: file.path,
      fileName: storedName,
      mimeType,
      parentId: targetFolderId,
    });
  } catch (err) {
    console.error('[Drive Upload Error]', err.message);
    throw new AppError('Failed to store file in Drive. Please try again.', 502);
  }

  await pool.execute(
    `INSERT INTO uploads
      (collection_id, uploader_name, original_name, stored_name, mime_type, size_bytes, drive_file_id, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      collection.id,
      uploaderName,
      file.originalname.slice(0, 255),
      storedName,
      mimeType,
      file.size,
      driveFile.id,
      ipAddress || null,
    ]
  );

  return {
    ok: true,
    fileName: file.originalname,
  };
}

async function initResumableUpload({ collection, rawName, fileName, fileSize, headerBase64, origin }) {
  const maxBytes = collection.maxFileMb * 1024 * 1024;
  if (fileSize > maxBytes) {
    throw new AppError(`File exceeds maximum allowed size (${collection.maxFileMb} MB)`, 400);
  }

  const uploaderName = sanitize(String(rawName || '').trim());
  const headerBuffer = headerBase64 ? Buffer.from(headerBase64, 'base64') : Buffer.alloc(0);
  const { ext, mimeType } = await validateFileBuffer(headerBuffer, fileName, collection.allowedTypes);

  const [[countRow]] = await pool.execute(
    'SELECT COUNT(*) AS count FROM uploads WHERE collection_id = ? AND uploader_name = ?',
    [collection.id, uploaderName]
  );

  if (Number(countRow.count) >= collection.maxFilesPerUser) {
    throw new AppError(
      `Upload limit reached (${collection.maxFilesPerUser} files max per person)`,
      400
    );
  }

  let targetFolderId;
  try {
    targetFolderId = await resolveTargetFolder(collection, uploaderName);
  } catch (err) {
    console.error('[Drive Folder Error]', err.message);
    throw new AppError('Failed to prepare upload folder in Drive. Please try again.', 502);
  }

  const storedName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;

  let uploadUrl;
  try {
    uploadUrl = await driveService.createResumableUploadSession({
      fileName: storedName,
      mimeType,
      sizeBytes: fileSize,
      parentId: targetFolderId,
      origin,
    });
  } catch (err) {
    console.error('[Drive Resumable Init Error]', err.message);
    throw new AppError('Failed to initialize Drive upload session. Please try again.', 502);
  }

  const completionToken = jwt.sign(
    {
      purpose: 'upload_complete',
      collectionId: collection.id,
      uploaderName,
      originalName: fileName.slice(0, 255),
      storedName,
      mimeType,
      sizeBytes: fileSize,
    },
    env.JWT_SECRET,
    { expiresIn: '24h' }
  );

  return {
    uploadUrl,
    completionToken,
    storedName,
  };
}

async function completeResumableUpload({ collectionId, completionToken, driveFileId, ipAddress }) {
  let payload;
  try {
    payload = jwt.verify(completionToken, env.JWT_SECRET);
  } catch {
    throw new AppError('Invalid or expired upload completion token', 400);
  }

  if (payload.purpose !== 'upload_complete' || payload.collectionId !== collectionId) {
    throw new AppError('Upload completion token does not match collection', 400);
  }

  await pool.execute(
    `INSERT INTO uploads
      (collection_id, uploader_name, original_name, stored_name, mime_type, size_bytes, drive_file_id, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.collectionId,
      payload.uploaderName,
      payload.originalName,
      payload.storedName,
      payload.mimeType,
      payload.sizeBytes,
      driveFileId,
      ipAddress || null,
    ]
  );

  return {
    ok: true,
    fileName: payload.originalName,
  };
}

module.exports = {
  processUpload,
  validateFileType,
  validateFileBuffer,
  resolveTargetFolder,
  initResumableUpload,
  completeResumableUpload,
};
