import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { STAFF_ACCESS, staffAccess, validateStaffAccess } from '../lib/staffAccess.js';
import * as v from '../lib/validate.js';

const router = Router();
const fields = 'id, name, email, phone, role, active, created_at, staff_permissions';

function presentStaff({ staff_permissions, ...user }) {
  return {
    ...user,
    role: user.role === 'owner' ? 'owner' : 'staff',
    permissions: staffAccess({ role: user.role, staff_permissions }),
  };
}

function validatePassword(password) {
  if (password && (password.length < 8 || Buffer.byteLength(password) > 72)) {
    throw badRequest('Use a password of at least 8 characters and at most 72 bytes.');
  }
}

router.use(requireRole('owner'));

router.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT ${fields} FROM users WHERE gym_id = $1
       ORDER BY active DESC, (role = 'owner') DESC, name`,
    [req.user.gymId],
  );
  res.json({ items: rows.map(presentStaff), permission_options: STAFF_ACCESS });
});

router.post('/', async (req, res) => {
  const b = req.body || {};
  const name = v.str(b.name, 'Name', { required: true, max: 120 });
  const email = v.email(b.email, 'Email', { required: true });
  const phone = v.phone(b.phone, 'Mobile number');
  const password = v.str(b.password, 'Password', { required: true, max: 100 });
  validatePassword(password);
  if (b.role && !['staff', 'trainer'].includes(b.role)) throw badRequest('This form creates staff accounts.');
  const permissions = b.permissions === undefined ? [] : validateStaffAccess(b.permissions);
  const active = v.bool(b.active, true);
  const { rows } = await query(
    `INSERT INTO users (gym_id, name, email, phone, password_hash, role, active, staff_permissions)
     VALUES ($1, $2, $3, $4, $5, 'staff', $6, $7)
     RETURNING ${fields}`,
    [req.user.gymId, name, email, phone, await bcrypt.hash(password, 10), active, permissions],
  );
  res.status(201).json(presentStaff(rows[0]));
});

router.put('/:id', async (req, res) => {
  const id = v.idParam(req.params.id);
  const b = req.body || {};
  const name = v.str(b.name, 'Name', { required: true, max: 120 });
  const phone = v.phone(b.phone, 'Mobile number');
  const active = v.bool(b.active, true);
  const password = v.str(b.password, 'Password', { max: 100 });
  validatePassword(password);

  if (id === req.user.id && (!active || b.permissions !== undefined)) {
    throw badRequest('You cannot remove your own owner access.');
  }
  if (id !== req.user.id && b.role === 'owner') throw badRequest('Staff accounts cannot be promoted from this form.');

  const params = [id, req.user.gymId, name, phone, active, req.user.id];
  let set = 'name = $3, phone = $4, active = $5';
  if (b.permissions !== undefined) {
    params.push(validateStaffAccess(b.permissions));
    set += `, staff_permissions = $${params.length}`;
  }
  if (password || !active) set += ', auth_version = auth_version + 1';
  if (password) {
    params.push(await bcrypt.hash(password, 10));
    set += `, password_hash = $${params.length}`;
  }
  const { rows } = await query(
    `UPDATE users SET ${set}
      WHERE id = $1 AND gym_id = $2 AND (role <> 'owner' OR id = $6) RETURNING ${fields}`,
    params,
  );
  if (!rows[0]) throw notFound('Staff member');
  res.json(presentStaff(rows[0]));
});

export default router;
