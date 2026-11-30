import { Router } from 'express';
import { query, tx } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { assertStaffAccess, requireStaffAccess } from '../lib/staffAccess.js';
import { today as todayIST } from '../lib/dates.js';
import { notFound } from '../lib/errors.js';
import { createMembership, createPayment, loadPlan } from '../lib/members.js';
import * as v from '../lib/validate.js';

const router = Router();
const STATUSES = ['new', 'follow_up', 'joined', 'lost'];
const SOURCES = ['walk_in', 'phone', 'instagram', 'facebook', 'referral', 'google', 'other'];

router.get('/', async (req, res) => {
  const gymId = req.user.gymId;
  const today = todayIST();
  const status = v.oneOf(req.query.status, 'status', [...STATUSES, 'open', 'due'], { def: 'open' });
  const search = v.str(req.query.search, 'search', { max: 100 });

  const params = [gymId, today];
  let where = 'e.gym_id = $1';
  if (status === 'open') where += " AND e.status IN ('new', 'follow_up')";
  else if (status === 'due') where += " AND e.status IN ('new', 'follow_up') AND e.next_follow_up <= $2::date";
  else {
    params.push(status);
    where += ` AND e.status = $${params.length}`;
  }
  if (search) {
    params.push(`%${search}%`);
    where += ` AND (e.name ILIKE $${params.length} OR e.phone LIKE $${params.length})`;
  }

  const [list, counts] = await Promise.all([
    query(
      `SELECT e.*, (e.next_follow_up IS NOT NULL AND e.next_follow_up <= $2::date AND e.status IN ('new','follow_up')) AS overdue
         FROM enquiries e WHERE ${where}
        ORDER BY e.next_follow_up ASC NULLS LAST, e.created_at DESC LIMIT 300`,
      params,
    ),
    query(
      `SELECT COUNT(*) FILTER (WHERE status IN ('new','follow_up'))::int AS open,
              COUNT(*) FILTER (WHERE status IN ('new','follow_up') AND next_follow_up <= $2::date)::int AS due,
              COUNT(*) FILTER (WHERE status = 'new')::int AS new,
              COUNT(*) FILTER (WHERE status = 'follow_up')::int AS follow_up,
              COUNT(*) FILTER (WHERE status = 'joined')::int AS joined,
              COUNT(*) FILTER (WHERE status = 'lost')::int AS lost
         FROM enquiries WHERE gym_id = $1`,
      [gymId, today],
    ),
  ]);
  res.json({ items: list.rows, counts: counts.rows[0] });
});

function body(b, { partial = false } = {}) {
  return {
    name: v.str(b.name, 'Name', { required: !partial, max: 120 }),
    phone: v.phone(b.phone, 'Mobile number', { required: !partial }),
    source: v.oneOf(b.source, 'Source', SOURCES, { def: 'walk_in' }),
    interested_in: v.str(b.interested_in, 'Interested in', { max: 120 }),
    status: v.oneOf(b.status, 'Status', STATUSES, { def: 'new' }),
    next_follow_up: v.date(b.next_follow_up, 'Next follow-up'),
    notes: v.str(b.notes, 'Notes', { max: 1000 }),
  };
}

router.post('/', requireStaffAccess('manage_leads'), async (req, res) => {
  const e = body(req.body || {});
  const { rows } = await query(
    `INSERT INTO enquiries (gym_id, name, phone, source, interested_in, status, next_follow_up, notes, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [req.user.gymId, e.name, e.phone, e.source, e.interested_in, e.status, e.next_follow_up, e.notes, req.user.id],
  );
  res.status(201).json(rows[0]);
});

router.put('/:id', requireStaffAccess('manage_leads'), async (req, res) => {
  const id = v.idParam(req.params.id);
  const e = body(req.body || {});
  const { rows } = await query(
    `UPDATE enquiries SET name = $3, phone = $4, source = $5, interested_in = $6, status = $7,
            next_follow_up = $8, notes = $9, updated_at = now()
      WHERE id = $1 AND gym_id = $2 RETURNING *`,
    [id, req.user.gymId, e.name, e.phone, e.source, e.interested_in, e.status, e.next_follow_up, e.notes],
  );
  if (!rows[0]) throw notFound('Enquiry');
  res.json(rows[0]);
});

// Quick status change from the board: { status, next_follow_up? }
router.patch('/:id/status', requireStaffAccess('manage_leads'), async (req, res) => {
  const id = v.idParam(req.params.id);
  const status = v.oneOf(req.body?.status, 'Status', STATUSES, { required: true });
  const next = v.date(req.body?.next_follow_up, 'Next follow-up');
  const { rows } = await query(
    `UPDATE enquiries SET status = $3, next_follow_up = COALESCE($4::date, next_follow_up), updated_at = now()
      WHERE id = $1 AND gym_id = $2 RETURNING *`,
    [id, req.user.gymId, status, next],
  );
  if (!rows[0]) throw notFound('Enquiry');
  res.json(rows[0]);
});

router.delete('/:id', requireRole('owner'), async (req, res) => {
  const id = v.idParam(req.params.id);
  const { rowCount } = await query('DELETE FROM enquiries WHERE id = $1 AND gym_id = $2', [id, req.user.gymId]);
  if (!rowCount) throw notFound('Enquiry');
  res.json({ ok: true });
});

// Turn an enquiry into a member (optionally with a plan and payment).
router.post('/:id/convert', requireStaffAccess('manage_leads', 'manage_members'), async (req, res) => {
  const gymId = req.user.gymId;
  const id = v.idParam(req.params.id);
  const today = todayIST();
  const b = req.body || {};
  const planId = v.int(b.plan_id, 'Plan', { min: 1 });
  const discount = v.int(b.discount, 'Discount', { min: 0, def: 0 });
  const payAmount = v.int(b.payment?.amount, 'Amount paid', { min: 0, def: 0 });
  if (payAmount > 0) assertStaffAccess(req.user, 'record_payments');
  const payMethod = v.oneOf(b.payment?.method, 'Payment method', ['cash', 'upi', 'card', 'bank'], { def: 'cash' });

  const result = await tx(async (db) => {
    const e = await db.query('SELECT * FROM enquiries WHERE id = $1 AND gym_id = $2', [id, gymId]);
    const enq = e.rows[0];
    if (!enq) throw notFound('Enquiry');

    // Reuse the member if this phone number already exists.
    const existing = await db.query('SELECT id FROM members WHERE gym_id = $1 AND phone = $2', [gymId, enq.phone]);
    let memberId = existing.rows[0]?.id;
    if (!memberId) {
      const m = await db.query(
        `INSERT INTO members (gym_id, name, phone, joined_on, notes) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [gymId, enq.name, enq.phone, today, enq.notes],
      );
      memberId = m.rows[0].id;
    }

    let membership = null;
    let payment = null;
    if (planId) {
      const plan = await loadPlan(db, gymId, planId);
      membership = await createMembership(db, { gymId, memberId, plan, startDate: today, discount, userId: req.user.id });
      if (payAmount > 0) {
        payment = await createPayment(db, {
          gymId, memberId, membershipId: membership.id, amount: payAmount, method: payMethod, paidOn: today, userId: req.user.id,
        });
      }
    }
    await db.query(`UPDATE enquiries SET status = 'joined', member_id = $3, updated_at = now() WHERE id = $1 AND gym_id = $2`, [id, gymId, memberId]);
    return { member_id: memberId, membership, payment };
  });

  res.status(201).json(result);
});

export default router;
