const express = require('express');
const publicController = require('../controllers/public.controller');
const { uploadLimiter } = require('../middleware/rateLimit');
const { resolveUploadCollection, handleMultipartUpload } = require('../middleware/validateUpload');

const router = express.Router();

router.get('/u/:token', publicController.serveUploadPage);
router.get('/api/link/:token', publicController.getLinkInfo);
router.post(
  '/api/upload/:token/init',
  uploadLimiter,
  resolveUploadCollection,
  publicController.initUpload
);
router.post(
  '/api/upload/:token/complete',
  uploadLimiter,
  resolveUploadCollection,
  publicController.completeUpload
);
router.post(
  '/api/upload/:token',
  uploadLimiter,
  resolveUploadCollection,
  handleMultipartUpload,
  publicController.uploadFile
);

module.exports = router;
