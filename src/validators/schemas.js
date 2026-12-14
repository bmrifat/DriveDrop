const { z } = require('zod');

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const createCollectionSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(150, 'Title must be at most 150 characters'),
  allowedTypes: z
    .union([
      z.array(z.string().trim().min(1)),
      z.string().trim().min(1),
    ])
    .optional()
    .default(['jpg', 'jpeg', 'png', 'webp', 'pdf']),
  maxFileMb: z.coerce.number().int().min(1).max(102400).optional().default(10),
  maxFilesPerUser: z.coerce.number().int().min(1).max(100).optional().default(10),
  expiresAt: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((val) => (val === '' ? null : val))
    .refine(
      (val) => val === null || val === undefined || !Number.isNaN(Date.parse(val)),
      'Invalid expiration date'
    ),
  createUploaderSubfolder: z.boolean().optional().default(true),
});

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive('Invalid collection ID'),
});

const tokenParamSchema = z.object({
  token: z
    .string()
    .trim()
    .min(8, 'Invalid link token')
    .max(32, 'Invalid link token')
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid link token'),
});

const initResumableSchema = z.object({
  name: z.string().trim().min(2, 'Uploader name must be between 2 and 60 characters').max(60),
  fileName: z.string().trim().min(1, 'File name is required').max(255),
  fileSize: z.coerce.number().int().positive('File size must be greater than 0'),
  headerBase64: z.string().max(16384).optional().default(''),
});

const completeResumableSchema = z.object({
  completionToken: z.string().min(1, 'Completion token is required'),
  driveFileId: z.string().trim().min(1, 'Drive file ID is required').max(100),
});

module.exports = {
  loginSchema,
  createCollectionSchema,
  paginationSchema,
  idParamSchema,
  tokenParamSchema,
  initResumableSchema,
  completeResumableSchema,
};
