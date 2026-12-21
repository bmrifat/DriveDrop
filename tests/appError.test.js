const AppError = require('../src/utils/AppError');
const slugify = require('../src/utils/slugify');

describe('AppError', () => {
  test('defaults to statusCode 500 and isOperational true', () => {
    const err = new AppError('Something failed');
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe('Something failed');
    expect(err.statusCode).toBe(500);
    expect(err.isOperational).toBe(true);
  });

  test('accepts custom statusCode', () => {
    const err = new AppError('Not found', 404);
    expect(err.statusCode).toBe(404);
    expect(err.message).toBe('Not found');
  });
});

describe('slugify edge cases', () => {
  test('normalizes accented characters and truncates long titles', () => {
    expect(slugify('Café Résumé 2026')).toBe('cafe-resume-2026');
    const longSlug = slugify('word '.repeat(30));
    expect(longSlug.length).toBeLessThanOrEqual(60);
  });
});
