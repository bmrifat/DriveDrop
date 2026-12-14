require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('../src/config/db');

const BCRYPT_COST = 12;

async function main() {
  const [email, password] = process.argv.slice(2);

  if (!email || !password) {
    console.error('Usage: node scripts/create-admin.js <email> <password>');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Error: Password must be at least 8 characters.');
    process.exit(1);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  await pool.execute(
    `INSERT INTO admins (email, password_hash)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
    [normalizedEmail, passwordHash]
  );

  console.log(`Admin user ready: ${normalizedEmail}`);
  await pool.end();
}

main().catch(async (err) => {
  console.error('Failed to create admin:', err.message);
  await pool.end().catch(() => {});
  process.exit(1);
});
