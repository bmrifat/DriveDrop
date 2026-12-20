jest.mock('../src/config/db', () => ({
  execute: jest.fn(),
  query: jest.fn(),
  getConnection: jest.fn(),
}));

const tokenService = require('../src/services/tokenService');
const uploadService = require('../src/services/uploadService');

const VALID_PNG_HEADER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);
const FAKE_EXE_HEADER = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);

describe('tokenService.generateToken()', () => {
  test('generates URL-safe unique tokens of length >= 8', () => {
    const t1 = tokenService.generateToken();
    const t2 = tokenService.generateToken();
    expect(t1.length).toBeGreaterThanOrEqual(8);
    expect(t1).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(t1).not.toBe(t2);
  });
});

describe('uploadService.validateFileBuffer()', () => {
  test('accepts valid PNG buffer matching allowed extension', async () => {
    const result = await uploadService.validateFileBuffer(VALID_PNG_HEADER, 'photo.png', ['png', 'jpg']);
    expect(result).toEqual({ ext: 'png', mimeType: 'image/png' });
  });

  test('rejects disguised executable claiming to be .png', async () => {
    await expect(
      uploadService.validateFileBuffer(FAKE_EXE_HEADER, 'image.png', ['png'])
    ).rejects.toThrow(/does not match its extension/i);
  });

  test('rejects disallowed file extension', async () => {
    await expect(
      uploadService.validateFileBuffer(VALID_PNG_HEADER, 'script.exe', ['png', 'jpg'])
    ).rejects.toThrow(/not allowed/i);
  });
});
