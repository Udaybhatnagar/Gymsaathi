import { Router } from 'express';
import { query } from '../db.js';
import { requireStaffAccess } from '../lib/staffAccess.js';
import { notFound } from '../lib/errors.js';
import * as v from '../lib/validate.js';

const router = Router();

router.get('/', async (req, res) => {
  const includeInactive = v.bool(req.query.all, false);
  const { rows } = await query(
    `SELECT p.*, (SELECT COUNT(*)::int FROM memberships m WHERE m.plan_id = p.id) AS times_sold
       FROM plans p WHERE p.gym_id = $1 ${includeInactive ? '' : 'AND p.active'}
      ORDER BY p.active DESC, p.duration_days, p.price`,
    [req.user.gymId],
  );
  res.json({ items: rows });
});

function planBody(b) {
  return {
    name: v.str(b.name, 'Plan name', { required: true, max: 80 }),
    duration_days: v.int(b.duration_days, 'Duration (days)', { required: true, min: 1, max: 3650 }),
    price: v.int(b.price, 'Price', { required: true, min: 0, max: 10000000 }),
    description: v.str(b.description, 'Description', { max: 300 }),
    active: v.bool(b.active, true),
  };
}

router.post('/', requireStaffAccess('manage_plans'), async (req, res) => {
  const p = planBody(req.body || {});
  const { rows } = await query(
    'INSERT INTO plans (gym_id, name, duration_days, price, description, active) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
    [req.user.gymId, p.name, p.duration_days, p.price, p.description, p.active],
  );
  res.status(201).json(rows[0]);
});

router.put('/:id', requireStaffAccess('manage_plans'), async (req, res) => {
  const id = v.idParam(req.params.id);
  const p = planBody(req.body || {});
  const { rows } = await query(
    `UPDATE plans SET name = $3, duration_days = $4, price = $5, description = $6, active = $7
      WHERE id = $1 AND gym_id = $2 RETURNING *`,
    [id, req.user.gymId, p.name, p.duration_days, p.price, p.description, p.active],
  );
  if (!rows[0]) throw notFound('Plan');
  res.json(rows[0]);
});

// Plans are archived, not deleted, so past memberships keep their history.
router.delete('/:id', requireStaffAccess('manage_plans'), async (req, res) => {
  const id = v.idParam(req.params.id);
  const { rowCount } = await query('UPDATE plans SET active = false WHERE id = $1 AND gym_id = $2', [id, req.user.gymId]);
  if (!rowCount) throw notFound('Plan');
  res.json({ ok: true });
});

export default router;
