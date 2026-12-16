jest.mock('dotenv', () => ({ config: jest.fn() }));

describe('env validation', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  test('fails fast when JWT_SECRET is missing', () => {
    process.env.BASE_URL = 'http://localhost:3000';
    process.env.DB_HOST = 'localhost';
    process.env.DB_USER = 'root';
    process.env.DB_NAME = 'drivedrop';
    delete process.env.JWT_SECRET;

    expect(() => require('../src/config/env')).toThrow(/Invalid environment configuration/);
  });

  test('fails fast in production when Google Drive vars are missing', () => {
    process.env.NODE_ENV = 'production';
    process.env.BASE_URL = 'https://drop.example.com';
    process.env.DB_HOST = 'localhost';
    process.env.DB_USER = 'root';
    process.env.DB_NAME = 'drivedrop';
    process.env.JWT_SECRET = 'a_very_long_and_secure_random_jwt_secret_12345';
    delete process.env.GOOGLE_REFRESH_TOKEN;

    expect(() => require('../src/config/env')).toThrow(/Missing required production env vars/);
  });
});
