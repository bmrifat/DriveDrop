const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const env = require('../config/env');
const collectionService = require('../services/collectionService');
const AppError = require('../utils/AppError');
const {
  loginSchema,
  createCollectionSchema,
  paginationSchema,
  idParamSchema,
} = require('../validators/schemas');

const COOKIE_NAME = 'admin_token';

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  };
}

async function login(req, res, next) {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase();

    const [rows] = await pool.execute(
      'SELECT id, email, password_hash FROM admins WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    if (rows.length === 0) {
      throw new AppError('Invalid email or password', 401);
    }

    const admin = rows[0];
    const valid = await bcrypt.compare(password, admin.password_hash);
    if (!valid) {
      throw new AppError('Invalid email or password', 401);
    }

    const token = jwt.sign({ sub: admin.id, email: admin.email }, env.JWT_SECRET, {
      expiresIn: '8h',
    });

    res.cookie(COOKIE_NAME, token, getCookieOptions());
    return res.json({ ok: true, admin: { id: admin.id, email: admin.email } });
  } catch (err) {
    return next(err);
  }
}

function logout(req, res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  });
  return res.json({ ok: true });
}

async function createCollection(req, res, next) {
  try {
    const body = createCollectionSchema.parse(req.body);
    const collection = await collectionService.createCollection({
      adminId: req.admin.id,
      ...body,
    });
    return res.status(201).json(collection);
  } catch (err) {
    return next(err);
  }
}

async function listCollections(req, res, next) {
  try {
    const collections = await collectionService.listCollections();
    return res.json({ collections });
  } catch (err) {
    return next(err);
  }
}

async function getCollectionUploads(req, res, next) {
  try {
    const { id } = idParamSchema.parse(req.params);
    const query = paginationSchema.parse(req.query);
    const result = await collectionService.getCollectionUploads(id, query);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function toggleCollection(req, res, next) {
  try {
    const { id } = idParamSchema.parse(req.params);
    const result = await collectionService.toggleCollection(id);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function deleteCollection(req, res, next) {
  try {
    const { id } = idParamSchema.parse(req.params);
    const result = await collectionService.deleteCollection(id);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  login,
  logout,
  createCollection,
  listCollections,
  getCollectionUploads,
  toggleCollection,
  deleteCollection,
};
