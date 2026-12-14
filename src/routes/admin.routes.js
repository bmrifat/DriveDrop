const express = require('express');
const adminController = require('../controllers/admin.controller');
const adminAuth = require('../middleware/adminAuth');
const { loginLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/api/admin/login', loginLimiter, adminController.login);
router.post('/api/admin/logout', adminController.logout);

router.post('/api/admin/collections', adminAuth, adminController.createCollection);
router.get('/api/admin/collections', adminAuth, adminController.listCollections);
router.get('/api/admin/collections/:id/uploads', adminAuth, adminController.getCollectionUploads);
router.patch('/api/admin/collections/:id/toggle', adminAuth, adminController.toggleCollection);
router.delete('/api/admin/collections/:id', adminAuth, adminController.deleteCollection);

module.exports = router;
