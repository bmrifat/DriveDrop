const fs = require('fs');
const { google } = require('googleapis');

const RETRY_DELAY_MS = 500;

function getDriveClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !redirectUri || !refreshToken) {
    throw new Error(
      'Missing Google Drive OAuth2 credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, GOOGLE_REFRESH_TOKEN)'
    );
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  return google.drive({ version: 'v3', auth: oauth2Client });
}

function isTransientError(err) {
  const status = err?.code || err?.status || err?.response?.status;
  if (typeof status === 'number' && (status === 429 || status >= 500)) {
    return true;
  }
  const code = err?.code;
  return code === 'ECONNRESET' || code === 'ETIMEDOUT' || code === 'EAI_AGAIN';
}

async function withRetry(fn) {
  try {
    return await fn();
  } catch (err) {
    if (!isTransientError(err)) {
      throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return await fn();
  }
}

/**
 * Creates a folder in Google Drive.
 * @param {string} name
 * @param {string|null} parentId
 * @returns {Promise<{id: string, name: string}>}
 */
async function createFolder(name, parentId = null) {
  const drive = getDriveClient();
  const requestBody = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    requestBody.parents = [parentId];
  }

  const res = await withRetry(() =>
    drive.files.create({
      requestBody,
      fields: 'id, name',
    })
  );

  return { id: res.data.id, name: res.data.name };
}

/**
 * Uploads a local file to Google Drive via stream.
 * @param {{ filePath: string, fileName: string, mimeType: string, parentId: string }} params
 * @returns {Promise<{id: string, name: string, size: string}>}
 */
async function uploadFile({ filePath, fileName, mimeType, parentId }) {
  const drive = getDriveClient();

  const res = await withRetry(() =>
    drive.files.create({
      requestBody: {
        name: fileName,
        parents: [parentId],
      },
      media: {
        mimeType,
        body: fs.createReadStream(filePath),
      },
      fields: 'id, name, size',
    })
  );

  return {
    id: res.data.id,
    name: res.data.name,
    size: res.data.size,
  };
}

module.exports = {
  createFolder,
  uploadFile,
};
