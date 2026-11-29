import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, tx } from '../db.js';
import { signToken, requireAuth, requireSession } from '../middleware/auth.js';
import { badRequest, unauthorized } from '../lib/errors.js';
import { DEFAULT_PLANS, presentGym, slugify } from '../lib/gyms.js';
import { DEMO_LOGIN } from '../lib/demo.js';
import * as v from '../lib/validate.js';

const router = Router();

const presentUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, gym_id: u.gym_id });

// Create a new gym and its owner account.
router.post('/signup', async (req, res) => {
  const b = req.body || {};
  const gymName = v.str(b.gymName, 'Gym name', { required: true, max: 120 });
  const ownerName = v.str(b.ownerName, 'Your name', { required: true, max: 120 });
  const email = v.email(b.email, 'Email', { required: true });
  const phone = v.phone(b.phone, 'Mobile number', { required: true });
  const city = v.str(b.city, 'City', { max: 80 });
  const password = v.str(b.password, 'Password', { required: true, max: 100 });
  if (email === DEMO_LOGIN.email) throw badRequest('Use your own email address to create a gym.');
  if (password.length < 8) throw badRequest('Password must be at least 8 characters.');

  const hash = await bcrypt.hash(password, 10);

  const { user, gym } = await tx(async (db) => {
    const g = await db.query(
      `INSERT INTO gyms (name, slug, phone, email, city) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [gymName, slugify(gymName), phone, email, city],
    );
    const gymRow = g.rows[0];
    const u = await db.query(
      `INSERT INTO users (gym_id, name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, $5, 'owner') RETURNING *`,
      [gymRow.id, ownerName, email, phone, hash],
    );
    await db.query(
      `INSERT INTO plans (gym_id, name, duration_days, price)
       SELECT $1, name, duration_days, price
         FROM json_to_recordset($2::json) AS p(name text, duration_days integer, price integer)`,
      [gymRow.id, JSON.stringify(DEFAULT_PLANS)],
    );
    return { user: u.rows[0], gym: gymRow };
  });

  res.status(201).json({ token: signToken(user), user: presentUser(user), gym: presentGym(gym) });
});

router.post('/login', async (req, res) => {
  const email = v.email(req.body?.email, 'Email', { required: true });
  const password = v.str(req.body?.password, 'Password', { required: true, max: 100 });

  const { rows: [gym] } = await query(
    `SELECT g.*, row_to_json(u) AS account FROM users u JOIN gyms g ON g.id = u.gym_id
      WHERE lower(u.email) = $1`,
    [email],
  );
  const user = gym?.account;
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok) throw unauthorized('Wrong email or password.');
  if (!user.active) throw unauthorized('This account has been deactivated. Ask the gym owner.');

  res.json({ token: signToken(user), user: presentUser(user), gym: presentGym(gym) });
});

router.get('/me', requireSession, async (req, res) => {
  const { rows: [gym] } = await query(
    `SELECT g.*, json_build_object('id', u.id, 'gym_id', u.gym_id, 'name', u.name,
                                    'email', u.email, 'phone', u.phone, 'role', u.role) AS account
       FROM users u JOIN gyms g ON g.id = u.gym_id
      WHERE u.id = $1 AND u.gym_id = $2 AND u.active`,
    [req.session.uid, req.session.gid],
  );
  if (!gym) throw unauthorized('This account is no longer active.');
  res.json({ user: gym.account, gym: presentGym(gym) });
});

router.post('/change-password', requireAuth, async (req, res) => {
  const current = v.str(req.body?.currentPassword, 'Current password', { required: true, max: 100 });
  const next = v.str(req.body?.newPassword, 'New password', { required: true, max: 100 });
  if (next.length < 8) throw badRequest('New password must be at least 8 characters.');
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!(await bcrypt.compare(current, rows[0].password_hash))) throw badRequest('Current password is wrong.');
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(next, 10), req.user.id]);
  res.json({ ok: true });
});

export default router;
