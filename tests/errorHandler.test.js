const multer = require('multer');
const { z } = require('zod');
const AppError = require('../src/utils/AppError');
const errorHandler = require('../src/middleware/errorHandler');

function makeRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('errorHandler middleware', () => {
  const originalEnv = process.env.NODE_ENV;
  let errorSpy;

  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    errorSpy.mockRestore();
  });

  test('handles MulterError LIMIT_FILE_SIZE with 400', () => {
    const res = makeRes();
    errorHandler(new multer.MulterError('LIMIT_FILE_SIZE'), {}, res, jest.fn());
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'File exceeds maximum allowed size' });
  });

  test('handles ZodError with 400', () => {
    const res = makeRes();
    let zodErr;
    try {
      z.object({ name: z.string().min(2, 'Name too short') }).parse({ name: 'A' });
    } catch (e) {
      zodErr = e;
    }
    errorHandler(zodErr, {}, res, jest.fn());
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Name too short' });
  });

  test('handles AppError with its statusCode', () => {
    const res = makeRes();
    errorHandler(new AppError('Forbidden', 403), {}, res, jest.fn());
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ error: 'Forbidden' });
  });

  test('hides internal error message in production for non-operational errors', () => {
    process.env.NODE_ENV = 'production';
    const res = makeRes();
    errorHandler(new Error('DB connection string leaked'), {}, res, jest.fn());
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
  });
});
