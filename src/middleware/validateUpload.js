const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const tokenService = require('../services/tokenService');
const { tokenParamSchema } = require('../validators/schemas');

const TMP_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'drivedrop-tmp')
  : path.resolve(__dirname, '..', '..', 'tmp');

function ensureTmpDir() {
  if (!fs.existsSync(TMP_DIR)) {
    fs.mkdirSync(TMP_DIR, { recursive: true });
  }
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    ensureTmpDir();
    cb(null, TMP_DIR);
  },
  filename(req, file, cb) {
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, unique);
  },
});

async function resolveUploadCollection(req, res, next) {
  try {
    const { token } = tokenParamSchema.parse(req.params);
    req.collection = await tokenService.resolveActiveCollection(token);
    return next();
  } catch (err) {
    return next(err);
  }
}

function handleMultipartUpload(req, res, next) {
  const maxBytes = (req.collection?.maxFileMb || 10) * 1024 * 1024;
  const upload = multer({
    storage,
    limits: {
      fileSize: maxBytes,
      files: 1,
    },
  }).single('file');

  upload(req, res, next);
}

module.exports = {
  resolveUploadCollection,
  handleMultipartUpload,
};
