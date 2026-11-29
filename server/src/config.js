import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

if (isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.startsWith('change-me'))) {
  throw new Error('Set a strong JWT_SECRET in your environment before running in production.');
}

export const config = {
  isProd,
  port: Number(process.env.PORT) || 5000,
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/gymsaathi',
  dbSsl: process.env.DB_SSL === 'true',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-do-not-use-in-production',
  jwtExpiresIn: '7d',
  appUrl: (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  waGraphVersion: process.env.WA_GRAPH_VERSION || 'v24.0',
  platformAdminEmail: process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase(),
  platformAdminPasswordHash: process.env.PLATFORM_ADMIN_PASSWORD_HASH?.trim(),
};
