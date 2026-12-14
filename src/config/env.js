require('dotenv').config();
const { z } = require('zod');

const baseSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  BASE_URL: z.string().url(),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string().min(1),
  DB_PASS: z.string().default(''),
  DB_NAME: z.string().min(1),
  DB_SSL: z.enum(['true', 'false']).optional().default('false'),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_REDIRECT_URI: z.string().optional().default('http://localhost:3000/oauth2callback'),
  GOOGLE_REFRESH_TOKEN: z.string().optional().default(''),
  DRIVE_ROOT_FOLDER_ID: z.string().optional().default(''),
  JWT_SECRET: z.string().min(8, 'JWT_SECRET must be at least 8 characters'),
});

const parsed = baseSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

const env = parsed.data;

if (env.NODE_ENV === 'production') {
  const prodRequired = [
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'GOOGLE_REDIRECT_URI',
    'GOOGLE_REFRESH_TOKEN',
    'DRIVE_ROOT_FOLDER_ID',
  ];
  const missing = prodRequired.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required production env vars: ${missing.join(', ')}`);
  }
  if (env.JWT_SECRET === 'change_me_long_random' || env.JWT_SECRET.length < 32) {
    throw new Error('Production JWT_SECRET must be a strong random secret (>= 32 chars)');
  }
}

module.exports = env;
