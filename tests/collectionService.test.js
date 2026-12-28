process.env.NODE_ENV = 'test';
process.env.BASE_URL = 'http://localhost:3000';
process.env.DB_HOST = 'localhost';
process.env.DB_USER = 'root';
process.env.DB_NAME = 'drivedrop';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_collection_service';
process.env.DRIVE_ROOT_FOLDER_ID = 'root_123';

jest.mock('../src/services/driveService', () => ({
  createFolder: jest.fn(),
  uploadFile: jest.fn(),
  createResumableUploadSession: jest.fn(),
}));

jest.mock('../src/config/db', () => ({
  execute: jest.fn(),
  query: jest.fn(),
  getConnection: jest.fn(),
}));

const pool = require('../src/config/db');
const collectionService = require('../src/services/collectionService');

describe('collectionService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('createCollection rejects invalid allowedTypes with 400', async () => {
    await expect(
      collectionService.createCollection({
        adminId: 1,
        title: 'Bad Types',
        allowedTypes: ['!!!', '...'],
        maxFileMb: 10,
        maxFilesPerUser: 5,
        expiresAt: null,
        createUploaderSubfolder: true,
      })
    ).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringMatching(/At least one valid allowed file extension/i),
    });
  });

  test('deleteCollection throws 404 when collection does not exist', async () => {
    pool.execute.mockResolvedValueOnce([{ affectedRows: 0 }]);

    await expect(collectionService.deleteCollection(999)).rejects.toMatchObject({
      statusCode: 404,
      message: 'Collection not found',
    });
  });

  test('deleteCollection returns ok true when row is deleted', async () => {
    pool.execute.mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await collectionService.deleteCollection(12);
    expect(res).toEqual({ ok: true });
    expect(pool.execute).toHaveBeenCalledWith('DELETE FROM collections WHERE id = ?', [12]);
  });
});
