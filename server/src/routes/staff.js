import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { today as todayIST } from '../lib/dates.js';
import * as v from '../lib/validate.js';

const router = Router();
const ROLES = ['owner', 'staff', 'trainer'];

// Everyone can see the list (needed to pick a trainer); only owners change it.
router.get('/', async (req, res) => {
  const today = todayIST();
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.phone, u.role, u.active, u.created_at,
            (SELECT COUNT(*)::int FROM member_summary s WHERE s.trainer_id = u.id AND s.plan_end >= $2::date) AS active_clients
       FROM users u WHERE u.gym_id = $1
      ORDER BY u.active DESC, CASE u.role WHEN 'owner' THEN 0 WHEN 'staff' THEN 1 ELSE 2 END, u.name`,
    [req.user.gymId, today],
  );
  res.json({ items: rows });
});

router.post('/', requireRole('owner'), async (req, res) => {
  const b = req.body || {};
  const name = v.str(b.name, 'Name', { required: true, max: 120 });
  const email = v.email(b.email, 'Email', { required: true });
  const phone = v.phone(b.phone, 'Mobile number');
  const role = v.oneOf(b.role, 'Role', ROLES, { def: 'staff' });
  const password = v.str(b.password, 'Password', { required: true, max: 100 });
  if (password.length < 8) throw badRequest('Password must be at least 8 characters.');

  const { rows } = await query(
    `INSERT INTO users (gym_id, name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, name, email, phone, role, active, created_at`,
    [req.user.gymId, name, email, phone, await bcrypt.hash(password, 10), role],
  );
  res.status(201).json(rows[0]);
});

router.put('/:id', requireRole('owner'), async (req, res) => {
  const id = v.idParam(req.params.id);
  const b = req.body || {};
  const name = v.str(b.name, 'Name', { required: true, max: 120 });
  const phone = v.phone(b.phone, 'Mobile number');
  const role = v.oneOf(b.role, 'Role', ROLES, { required: true });
  const active = v.bool(b.active, true);
  const password = v.str(b.password, 'Password', { max: 100 });
  if (password && password.length < 8) throw badRequest('Password must be at least 8 characters.');

  if (id === req.user.id && (role !== 'owner' || !active)) {
    throw badRequest('You cannot remove your own owner access.');
  }

  const params = [id, req.user.gymId, name, phone, role, active];
  let set = 'name = $3, phone = $4, role = $5, active = $6';
  if (password) {
    params.push(await bcrypt.hash(password, 10));
    set += `, password_hash = $${params.length}`;
  }
  const { rows } = await query(
    `UPDATE users SET ${set} WHERE id = $1 AND gym_id = $2 RETURNING id, name, email, phone, role, active, created_at`,
    params,
  );
  if (!rows[0]) throw notFound('Staff member');
  res.json(rows[0]);
});

export default router;
