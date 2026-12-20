const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const request = require('supertest');

// Set valid test env before loading app
process.env.NODE_ENV = 'test';
process.env.PORT = '3000';
process.env.BASE_URL = 'http://localhost:3000';
process.env.DB_HOST = 'localhost';
process.env.DB_USER = 'root';
process.env.DB_PASS = '';
process.env.DB_NAME = 'drivedrop';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_jest_suite';
process.env.DRIVE_ROOT_FOLDER_ID = 'root_folder_123';

jest.mock('../src/services/driveService', () => ({
  createFolder: jest.fn(),
  uploadFile: jest.fn(),
  createResumableUploadSession: jest.fn(),
}));

const mockConn = {
  beginTransaction: jest.fn().mockResolvedValue(),
  execute: jest.fn(),
  commit: jest.fn().mockResolvedValue(),
  rollback: jest.fn().mockResolvedValue(),
  release: jest.fn(),
};

jest.mock('../src/config/db', () => ({
  execute: jest.fn(),
  query: jest.fn(),
  getConnection: jest.fn(),
}));

const driveService = require('../src/services/driveService');
const pool = require('../src/config/db');
const app = require('../src/app');

const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

// Fake Windows PE executable header (MZ...)
const FAKE_EXE_BUFFER = Buffer.from([
  0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00,
  0xff, 0xff, 0x00, 0x00, 0xb8, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
]);

describe('DriveDrop API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pool.getConnection.mockResolvedValue(mockConn);
  });

  test('GET /health returns 200', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(typeof res.body.uptime).toBe('number');
    expect(typeof res.body.timestamp).toBe('string');
  });

  test('protected admin routes return 401 without cookie', async () => {
    const res = await request(app).get('/api/admin/collections');
    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
  });

  test('POST /api/admin/login rejects wrong password with 401', async () => {
    const hash = await bcrypt.hash('correct-pass', 4);
    pool.execute.mockResolvedValueOnce([[{ id: 1, email: 'admin@example.com', password_hash: hash }]]);

    const res = await request(app)
      .post('/api/admin/login')
      .send({ email: 'admin@example.com', password: 'wrong-password' });

    expect(res.status).toBe(401);
  });

  test('admin login + create collection + delete collection', async () => {
    const hash = await bcrypt.hash('secret1234', 4);
    pool.execute.mockResolvedValueOnce([[{ id: 1, email: 'admin@example.com', password_hash: hash }]]);

    const loginRes = await request(app)
      .post('/api/admin/login')
      .send({ email: 'admin@example.com', password: 'secret1234' });

    expect(loginRes.status).toBe(200);
    const cookies = loginRes.headers['set-cookie'];
    expect(cookies[0]).toMatch(/admin_token=/);
    expect(cookies[0]).toMatch(/HttpOnly/i);

    driveService.createFolder.mockResolvedValueOnce({ id: 'drive_col_1', name: 'batch-93_2026-12-15' });
    mockConn.execute
      .mockResolvedValueOnce([{ insertId: 42 }])
      .mockResolvedValueOnce([{ insertId: 99 }]);

    const createRes = await request(app)
      .post('/api/admin/collections')
      .set('Cookie', cookies)
      .send({
        title: 'Batch 93',
        allowedTypes: ['jpg', 'png'],
        maxFileMb: 5,
        maxFilesPerUser: 3,
        createUploaderSubfolder: true,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.id).toBe(42);
    expect(createRes.body.uploadUrl).toMatch(/^http:\/\/localhost:3000\/u\/[A-Za-z0-9_-]{8,}$/);
    expect(driveService.createFolder).toHaveBeenCalledWith(
      expect.stringMatching(/^batch-93_\d{4}-\d{2}-\d{2}$/),
      'root_folder_123'
    );

    pool.execute.mockResolvedValueOnce([{ affectedRows: 1 }]);
    const delRes = await request(app)
      .delete('/api/admin/collections/42')
      .set('Cookie', cookies);

    expect(delRes.status).toBe(200);
    expect(delRes.body).toEqual({ ok: true });
  });

  test('GET /api/link/:token returns 404 for expired or inactive link', async () => {
    pool.execute.mockResolvedValueOnce([
      [
        {
          id: 1,
          title: 'Expired',
          drive_folder_id: 'f1',
          create_uploader_subfolder: 1,
          allowed_types: 'jpg,png',
          max_file_mb: 5,
          max_files_per_user: 5,
          expires_at: '2020-01-01T00:00:00Z',
          collection_active: 1,
          link_active: 1,
        },
      ],
    ]);

    const res = await request(app).get('/api/link/abcdefghijk');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('This upload link is not active');
  });

  test('POST /api/upload/:token rejects renamed .exe as .jpg and cleans temp file', async () => {
    pool.execute.mockResolvedValueOnce([
      [
        {
          id: 10,
          title: 'Photos',
          drive_folder_id: 'col_drive_1',
          create_uploader_subfolder: 1,
          allowed_types: 'jpg,png',
          max_file_mb: 5,
          max_files_per_user: 5,
          expires_at: null,
          collection_active: 1,
          link_active: 1,
        },
      ],
    ]);

    const res = await request(app)
      .post('/api/upload/validtoken12')
      .field('name', 'Rafiq')
      .attach('file', FAKE_EXE_BUFFER, 'malware.jpg');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/does not match its extension/i);
    expect(driveService.uploadFile).not.toHaveBeenCalled();

    const tmpDir = path.resolve(__dirname, '..', 'tmp');
    if (fs.existsSync(tmpDir)) {
      expect(fs.readdirSync(tmpDir)).toHaveLength(0);
    }
  });

  test('POST /api/upload/:token enforces maxFilesPerUser limit', async () => {
    pool.execute
      .mockResolvedValueOnce([
        [
          {
            id: 10,
            title: 'Photos',
            drive_folder_id: 'col_drive_1',
            create_uploader_subfolder: 1,
            allowed_types: 'jpg,png',
            max_file_mb: 5,
            max_files_per_user: 2,
            expires_at: null,
            collection_active: 1,
            link_active: 1,
          },
        ],
      ])
      .mockResolvedValueOnce([[{ count: 2 }]]);

    const res = await request(app)
      .post('/api/upload/validtoken12')
      .field('name', 'Rafiq')
      .attach('file', VALID_JPEG_BUFFER, 'photo.jpg');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Upload limit reached/i);
    expect(driveService.uploadFile).not.toHaveBeenCalled();
  });

  test('POST /api/upload/:token uploads valid JPEG, handles race-safe subfolder, and deletes temp file', async () => {
    pool.execute
      // 1. resolveActiveCollection
      .mockResolvedValueOnce([
        [
          {
            id: 10,
            title: 'Photos',
            drive_folder_id: 'col_drive_1',
            create_uploader_subfolder: 1,
            allowed_types: 'jpg,png',
            max_file_mb: 5,
            max_files_per_user: 5,
            expires_at: null,
            collection_active: 1,
            link_active: 1,
          },
        ],
      ])
      // 2. count uploads
      .mockResolvedValueOnce([[{ count: 0 }]])
      // 3. check uploader_folders -> empty
      .mockResolvedValueOnce([[]])
      // 4. insert uploader_folders -> ER_DUP_ENTRY race condition
      .mockRejectedValueOnce(Object.assign(new Error('Duplicate'), { code: 'ER_DUP_ENTRY' }))
      // 5. re-select winning uploader_folders row
      .mockResolvedValueOnce([[{ drive_folder_id: 'winning_subfolder_99' }]])
      // 6. insert uploads
      .mockResolvedValueOnce([{ insertId: 1 }]);

    driveService.createFolder.mockResolvedValueOnce({ id: 'lost_race_folder', name: 'Rafiq' });
    driveService.uploadFile.mockResolvedValueOnce({ id: 'drive_file_777', name: '123.jpg', size: '22' });

    const res = await request(app)
      .post('/api/upload/validtoken12')
      .field('name', '../../Rafiq')
      .attach('file', VALID_JPEG_BUFFER, 'photo.jpg');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, fileName: 'photo.jpg' });
    expect(driveService.uploadFile).toHaveBeenCalledWith(
      expect.objectContaining({
        parentId: 'winning_subfolder_99',
        mimeType: 'image/jpeg',
      })
    );

    const tmpDir = path.resolve(__dirname, '..', 'tmp');
    if (fs.existsSync(tmpDir)) {
      expect(fs.readdirSync(tmpDir)).toHaveLength(0);
    }
  });

  test('POST /api/upload/:token returns 502 if Drive upload fails and does not insert DB row', async () => {
    pool.execute
      .mockResolvedValueOnce([
        [
          {
            id: 10,
            title: 'Photos',
            drive_folder_id: 'col_drive_1',
            create_uploader_subfolder: 0,
            allowed_types: 'jpg,png',
            max_file_mb: 5,
            max_files_per_user: 5,
            expires_at: null,
            collection_active: 1,
            link_active: 1,
          },
        ],
      ])
      .mockResolvedValueOnce([[{ count: 0 }]]);

    driveService.uploadFile.mockRejectedValueOnce(new Error('Drive 503'));

    const res = await request(app)
      .post('/api/upload/validtoken12')
      .field('name', 'Rafiq')
      .attach('file', VALID_JPEG_BUFFER, 'photo.jpg');

    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/Failed to store file in Drive/i);
    // Only 2 pool.execute calls (resolveActiveCollection + count), no INSERT into uploads
    expect(pool.execute).toHaveBeenCalledTimes(2);
  });

  test('resumable init + complete works for 60 GB file and rejects disguised .exe', async () => {
    const sixtyGbBytes = 60 * 1024 * 1024 * 1024;
    const collectionRow = {
      id: 10,
      title: 'Large Videos',
      drive_folder_id: 'col_drive_1',
      create_uploader_subfolder: 0,
      allowed_types: 'jpg,mp4',
      max_file_mb: 61440,
      max_files_per_user: 5,
      expires_at: null,
      collection_active: 1,
      link_active: 1,
    };

    // 1. Disguised .exe -> .jpg rejected at /init
    pool.execute.mockResolvedValueOnce([[collectionRow]]);
    const badInit = await request(app)
      .post('/api/upload/validtoken12/init')
      .send({
        name: 'Rafiq',
        fileName: 'fake.jpg',
        fileSize: 1024,
        headerBase64: FAKE_EXE_BUFFER.toString('base64'),
      });
    expect(badInit.status).toBe(400);
    expect(badInit.body.error).toMatch(/does not match its extension/i);

    // 2. Valid 60 GB JPEG/MP4 header -> /init returns uploadUrl + completionToken
    pool.execute
      .mockResolvedValueOnce([[collectionRow]])
      .mockResolvedValueOnce([[{ count: 0 }]]);
    driveService.createResumableUploadSession.mockResolvedValueOnce(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=abc'
    );

    const initRes = await request(app)
      .post('/api/upload/validtoken12/init')
      .set('Origin', 'http://localhost:3000')
      .send({
        name: 'Rafiq',
        fileName: 'big-photo.jpg',
        fileSize: sixtyGbBytes,
        headerBase64: VALID_JPEG_BUFFER.toString('base64'),
      });

    expect(initRes.status).toBe(200);
    expect(initRes.body.uploadUrl).toContain('upload_id=abc');
    expect(initRes.body.completionToken).toBeDefined();

    // 3. /complete logs upload in MySQL
    pool.execute
      .mockResolvedValueOnce([[collectionRow]])
      .mockResolvedValueOnce([{ insertId: 501 }]);

    const completeRes = await request(app)
      .post('/api/upload/validtoken12/complete')
      .send({
        completionToken: initRes.body.completionToken,
        driveFileId: 'drive_60gb_file_id',
      });

    expect(completeRes.status).toBe(200);
    expect(completeRes.body).toEqual({ ok: true, fileName: 'big-photo.jpg' });
  });
});
