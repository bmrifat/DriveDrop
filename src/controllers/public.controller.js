const fs = require('fs');
const path = require('path');
const tokenService = require('../services/tokenService');
const uploadService = require('../services/uploadService');
const {
  tokenParamSchema,
  initResumableSchema,
  completeResumableSchema,
} = require('../validators/schemas');

const UPLOAD_HTML_PATH = path.resolve(__dirname, '..', '..', 'public', 'upload.html');

function serveUploadPage(req, res) {
  res.sendFile(UPLOAD_HTML_PATH);
}

async function getLinkInfo(req, res, next) {
  try {
    const { token } = tokenParamSchema.parse(req.params);
    const collection = await tokenService.resolveActiveCollection(token);

    return res.json({
      title: collection.title,
      allowedTypes: collection.allowedTypes,
      maxFileMb: collection.maxFileMb,
      maxFilesPerUser: collection.maxFilesPerUser,
      askName: true,
    });
  } catch (err) {
    return next(err);
  }
}

async function uploadFile(req, res, next) {
  try {
    const result = await uploadService.processUpload({
      collection: req.collection,
      rawName: req.body?.name,
      file: req.file,
      ipAddress: req.ip,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  } finally {
    if (req.file && req.file.path) {
      await fs.promises.unlink(req.file.path).catch(() => {});
    }
  }
}

async function initUpload(req, res, next) {
  try {
    const body = initResumableSchema.parse(req.body);
    const result = await uploadService.initResumableUpload({
      collection: req.collection,
      rawName: body.name,
      fileName: body.fileName,
      fileSize: body.fileSize,
      headerBase64: body.headerBase64,
      origin: req.headers.origin,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function completeUpload(req, res, next) {
  try {
    const body = completeResumableSchema.parse(req.body);
    const result = await uploadService.completeResumableUpload({
      collectionId: req.collection.id,
      completionToken: body.completionToken,
      driveFileId: body.driveFileId,
      ipAddress: req.ip,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  serveUploadPage,
  getLinkInfo,
  uploadFile,
  initUpload,
  completeUpload,
};
