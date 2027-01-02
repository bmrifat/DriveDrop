const { loginLimiter, uploadLimiter } = require('../src/middleware/rateLimit');

describe('rateLimit middleware', () => {
  test('exports loginLimiter and uploadLimiter as Express middleware functions', () => {
    expect(typeof loginLimiter).toBe('function');
    expect(typeof uploadLimiter).toBe('function');
    expect(loginLimiter.length).toBeGreaterThanOrEqual(2);
    expect(uploadLimiter.length).toBeGreaterThanOrEqual(2);
  });
});
