const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');

function adminAuth(req, res, next) {
  const token = req.cookies && req.cookies.admin_token;
  if (!token) {
    return next(new AppError('Authentication required', 401));
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    req.admin = {
      id: payload.sub,
      email: payload.email,
    };
    return next();
  } catch {
    return next(new AppError('Invalid or expired session', 401));
  }
}

module.exports = adminAuth;
