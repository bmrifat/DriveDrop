const multer = require('multer');
const { ZodError } = require('zod');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File exceeds maximum allowed size' });
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: 'Only one file may be uploaded per request' });
    }
    return res.status(400).json({ error: err.message });
  }

  if (err instanceof ZodError) {
    const message = err.issues.map((i) => i.message).join('; ') || 'Validation error';
    return res.status(400).json({ error: message });
  }

  const statusCode = err.statusCode || 500;
  const isServerError = statusCode >= 500;

  if (isServerError) {
    console.error('[Error]', err.message);
    if (process.env.NODE_ENV !== 'production' && err.stack) {
      console.error(err.stack);
    }
  }

  const message =
    isServerError && process.env.NODE_ENV === 'production' && !err.isOperational
      ? 'Internal server error'
      : err.message || 'Internal server error';

  return res.status(statusCode).json({ error: message });
}

module.exports = errorHandler;
