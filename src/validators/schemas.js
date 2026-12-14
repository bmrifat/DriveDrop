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
  maxFileMb: z.coerce.number().int().min(1).max(50).optional().default(10),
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

module.exports = {
  loginSchema,
  createCollectionSchema,
  paginationSchema,
  idParamSchema,
  tokenParamSchema,
};
