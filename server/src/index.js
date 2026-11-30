import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { pool } from './db.js';
import { errorHandler } from './lib/errors.js';
import { requireAuth } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import platformAdminRoutes from './routes/admin.js';
import dashboardRoutes from './routes/dashboard.js';
import memberRoutes from './routes/members.js';
import planRoutes from './routes/plans.js';
import paymentRoutes from './routes/payments.js';
import attendanceRoutes from './routes/attendance.js';
import enquiryRoutes from './routes/enquiries.js';
import staffRoutes from './routes/staff.js';
import reportRoutes from './routes/reports.js';
import settingsRoutes from './routes/settings.js';
import whatsappRoutes from './routes/whatsapp.js';
import publicRoutes from './routes/public.js';

export const app = express();

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(cors({ origin: config.isProd ? false : config.clientOrigin }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true });
});

// Public (no login)
app.use('/api/auth', authRoutes);
app.use('/api/admin', platformAdminRoutes);
app.use('/api/public', publicRoutes);

// Logged-in gym users
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/plans', requireAuth, planRoutes);
app.use('/api/payments', requireAuth, paymentRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/enquiries', requireAuth, enquiryRoutes);
app.use('/api/staff', requireAuth, staffRoutes);
app.use('/api/reports', requireAuth, reportRoutes);
app.use('/api/settings', requireAuth, settingsRoutes);
app.use('/api/whatsapp', requireAuth, whatsappRoutes);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

// In production, serve the built React app (client/dist) from the same server.
const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, '..', '..', 'client', 'dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(errorHandler);

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  // Add this column before accepting requests from clients with staff switches.
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS staff_permissions TEXT[]');
  app.listen(config.port, () => {
    console.log(`GymSaathi API running on http://localhost:${config.port}`);
  });
}
