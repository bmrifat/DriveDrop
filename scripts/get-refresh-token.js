require('dotenv').config();
const http = require('http');
const { URL } = require('url');
const { google } = require('googleapis');

const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const redirectUri = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/oauth2callback';

if (!clientId || !clientSecret) {
  console.error('Error: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set in .env');
  process.exit(1);
}

const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent',
  scope: ['https://www.googleapis.com/auth/drive.file'],
});

const parsedRedirect = new URL(redirectUri);
const port = Number(parsedRedirect.port) || 3000;
const callbackPath = parsedRedirect.pathname;

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://localhost:${port}`);
    if (reqUrl.pathname !== callbackPath) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const code = reqUrl.searchParams.get('code');
    const error = reqUrl.searchParams.get('error');

    if (error) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end(`OAuth error: ${error}`);
      console.error('OAuth error:', error);
      server.close();
      process.exit(1);
    }

    if (!code) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Missing authorization code');
      return;
    }

    const { tokens } = await oauth2Client.getToken(code);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h2>Authorization successful!</h2><p>You can close this tab and check your terminal.</p>');

    console.log('\n=== Google OAuth2 Tokens ===');
    if (tokens.refresh_token) {
      console.log(`GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`);
    } else {
      console.warn(
        'No refresh_token returned. Revoke app access in your Google Account permissions and re-run.'
      );
    }
    console.log('============================\n');

    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Failed to exchange code for tokens:', err.message);
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('Token exchange failed. Check terminal.');
    server.close();
    process.exit(1);
  }
});

server.listen(port, () => {
  console.log(`\nListening on ${redirectUri} for OAuth2 callback...`);
  console.log('\nOpen this URL in your browser and authorize DriveDrop:\n');
  console.log(authUrl);
  console.log('');
});
