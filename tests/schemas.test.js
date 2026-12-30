const {
  loginSchema,
  createCollectionSchema,
  paginationSchema,
  idParamSchema,
  tokenParamSchema,
  initResumableSchema,
  completeResumableSchema,
} = require('../src/validators/schemas');

describe('Zod validation schemas', () => {
  test('createCollectionSchema applies defaults and accepts up to 100 GB', () => {
    const parsed = createCollectionSchema.parse({
      title: 'Large Archive',
      maxFileMb: 61440,
    });
    expect(parsed.maxFileMb).toBe(61440);
    expect(parsed.maxFilesPerUser).toBe(10);
    expect(parsed.createUploaderSubfolder).toBe(true);
  });

  test('createCollectionSchema rejects invalid maxFileMb above 102400', () => {
    expect(() =>
      createCollectionSchema.parse({ title: 'Too Big', maxFileMb: 200000 })
    ).toThrow();
  });

  test('tokenParamSchema rejects short or invalid tokens', () => {
    expect(() => tokenParamSchema.parse({ token: 'abc' })).toThrow();
    expect(() => tokenParamSchema.parse({ token: 'bad$token!' })).toThrow();
    expect(tokenParamSchema.parse({ token: 'valid_Token-1' }).token).toBe('valid_Token-1');
  });

  test('paginationSchema and idParamSchema coerce positive integers', () => {
    expect(paginationSchema.parse({ page: '2', limit: '50' })).toEqual({ page: 2, limit: 50 });
    expect(idParamSchema.parse({ id: '7' })).toEqual({ id: 7 });
    expect(() => idParamSchema.parse({ id: '-1' })).toThrow();
  });

  test('loginSchema, initResumableSchema, and completeResumableSchema validate inputs', () => {
    expect(loginSchema.parse({ email: 'a@b.com', password: 'secret' })).toEqual({
      email: 'a@b.com',
      password: 'secret',
    });
    expect(() =>
      initResumableSchema.parse({ name: 'A', fileName: 'x.jpg', fileSize: 100 })
    ).toThrow();
    expect(
      completeResumableSchema.parse({ completionToken: 'tok', driveFileId: 'file_1' })
    ).toEqual({ completionToken: 'tok', driveFileId: 'file_1' });
  });
});
