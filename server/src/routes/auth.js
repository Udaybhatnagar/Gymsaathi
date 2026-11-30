import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { signToken, requirePasswordSession, requireSession } from '../middleware/auth.js';
import { badRequest, unauthorized } from '../lib/errors.js';
import { presentGym } from '../lib/gyms.js';
import { staffAccess } from '../lib/staffAccess.js';
import * as v from '../lib/validate.js';

const router = Router();

const presentUser = (u) => ({
  id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role === 'owner' ? 'owner' : 'staff',
  gym_id: u.gym_id, must_change_password: u.must_change_password,
  permissions: staffAccess(u),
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
  if (!user || !(await bcrypt.compare(password, user.password_hash))) throw unauthorized('Wrong email or password.');
  if (gym.platform_status !== 'active') throw unauthorized('Gym access is paused. Contact GymSaathi to renew or restore access.');
  if (!user.active) throw unauthorized('This account has been deactivated. Ask the gym owner.');
  res.json({ token: signToken(user), user: presentUser(user), gym: presentGym(gym) });
});

router.get('/me', requireSession, async (req, res) => {
  const { rows: [gym] } = await query(
    `SELECT g.*, json_build_object('id', u.id, 'gym_id', u.gym_id, 'name', u.name,
                                    'email', u.email, 'phone', u.phone, 'role', u.role,
                                    'must_change_password', u.must_change_password,
                                    'staff_permissions', u.staff_permissions) AS account
       FROM users u JOIN gyms g ON g.id = u.gym_id
      WHERE u.id = $1 AND u.gym_id = $2 AND u.active AND u.auth_version = $3 AND g.platform_status = 'active'`,
    [req.session.uid, req.session.gid, req.session.ver],
  );
  if (!gym) throw unauthorized('This account is no longer active.');
  res.json({ user: presentUser(gym.account), gym: presentGym(gym) });
});

router.post('/change-password', requirePasswordSession, async (req, res) => {
  const current = v.str(req.body?.currentPassword, 'Current password', { required: true, max: 100 });
  const next = v.str(req.body?.newPassword, 'New password', { required: true, max: 72 });
  if (next.length < 8 || Buffer.byteLength(next) > 72) throw badRequest('Use a password of at least 8 characters and at most 72 bytes.');
  const { rows: [account] } = await query('SELECT password_hash FROM users WHERE id = $1 AND auth_version = $2', [req.user.id, req.user.auth_version]);
  if (!account || !(await bcrypt.compare(current, account.password_hash))) throw badRequest('Current password is wrong.');
  if (await bcrypt.compare(next, account.password_hash)) throw badRequest('Choose a different password.');
  const hash = await bcrypt.hash(next, 10);
  const { rows: [user] } = await query(
    `UPDATE users SET password_hash = $3, must_change_password = false, auth_version = auth_version + 1
       WHERE id = $1 AND auth_version = $2 AND active RETURNING *`,
    [req.user.id, req.user.auth_version, hash],
  );
  if (!user) throw unauthorized();
  res.json({ token: signToken(user), user: presentUser(user) });
});

export default router;
