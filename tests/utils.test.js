const sanitize = require('../src/utils/sanitize');
const slugify = require('../src/utils/slugify');

describe('sanitize()', () => {
  test('strips path traversal and forbidden characters', () => {
    expect(sanitize('../../etc/passwd')).toBe('etcpasswd');
    expect(sanitize('a/b\\c:d*e?f"g<h>i|j')).toBe('abcdefghij');
  });

  test('strips control characters and collapses whitespace to underscore', () => {
    expect(sanitize('  Md.   Rafiqul\tIslam\n')).toBe('Md_Rafiqul_Islam');
    expect(sanitize('Alice\x00\x1fBob')).toBe('AliceBob');
  });

  test('truncates to 60 characters', () => {
    const longName = 'A'.repeat(80);
    expect(sanitize(longName)).toHaveLength(60);
  });

  test('falls back to Unknown when empty after sanitization', () => {
    expect(sanitize('')).toBe('Unknown');
    expect(sanitize('...///\\\\')).toBe('Unknown');
    expect(sanitize('   ')).toBe('Unknown');
  });
});

describe('slugify()', () => {
  test('converts title to lowercase hyphenated slug', () => {
    expect(slugify('Batch 93 Photos!')).toBe('batch-93-photos');
  });

  test('falls back to collection when empty', () => {
    expect(slugify('!!!')).toBe('collection');
  });
});
