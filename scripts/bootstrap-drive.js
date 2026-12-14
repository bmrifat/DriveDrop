require('dotenv').config();
const fs = require('fs');
const path = require('path');
const os = require('os');
const driveService = require('../src/services/driveService');

async function main() {
  console.log('Creating root folder "DriveDrop" in Google Drive...');
  const folder = await driveService.createFolder('DriveDrop');
  console.log(`Created folder: ${folder.name} (ID: ${folder.id})`);

  const testFilePath = path.join(os.tmpdir(), `drivedrop-bootstrap-${Date.now()}.txt`);
  fs.writeFileSync(testFilePath, 'DriveDrop bootstrap verification file.\n', 'utf8');

  try {
    console.log('Uploading verification test file...');
    const uploaded = await driveService.uploadFile({
      filePath: testFilePath,
      fileName: 'drivedrop-bootstrap-test.txt',
      mimeType: 'text/plain',
      parentId: folder.id,
    });
    console.log(`Uploaded test file: ${uploaded.name} (ID: ${uploaded.id})`);
  } finally {
    if (fs.existsSync(testFilePath)) {
      fs.unlinkSync(testFilePath);
    }
  }

  console.log('\nAdd this to your .env file:');
  console.log(`DRIVE_ROOT_FOLDER_ID=${folder.id}\n`);
}

main().catch((err) => {
  console.error('Bootstrap failed:', err.message);
  process.exit(1);
});
