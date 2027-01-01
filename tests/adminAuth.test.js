process.env.NODE_ENV = 'test';
process.env.BASE_URL = 'http://localhost:3000';
process.env.DB_HOST = 'localhost';
process.env.DB_USER = 'root';
process.env.DB_NAME = 'drivedrop';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_admin_auth';

const jwt = require('jsonwebtoken');
const adminAuth = require('../src/middleware/adminAuth');

describe('adminAuth middleware', () => {
  test('calls next with 401 AppError when cookie is missing', () => {
    const req = { cookies: {} };
    const next = jest.fn();

    adminAuth(req, {}, next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(401);
    expect(err.message).toMatch(/Authentication required/i);
  });

  test('calls next with 401 AppError when JWT is invalid', () => {
    const req = { cookies: { admin_token: 'invalid.jwt.token' } };
    const next = jest.fn();

    adminAuth(req, {}, next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(401);
    expect(err.message).toMatch(/Invalid or expired/i);
  });

  test('attaches req.admin and calls next() with no error for valid JWT', () => {
    const token = jwt.sign({ sub: 42, email: 'admin@example.com' }, process.env.JWT_SECRET, {
      expiresIn: '1h',
    });
    const req = { cookies: { admin_token: token } };
    const next = jest.fn();

    adminAuth(req, {}, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.admin).toEqual({ id: 42, email: 'admin@example.com' });
  });
});
