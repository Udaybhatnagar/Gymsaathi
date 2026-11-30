import { Router } from 'express';
import { query, tx } from '../db.js';
import { activeGymScope, requireAuth, requireRole, requireSession } from '../middleware/auth.js';
import { assertStaffAccess, requireStaffAccess } from '../lib/staffAccess.js';
import { addDays, daysBetween, today as todayIST } from '../lib/dates.js';
import { badRequest, conflict, notFound, unauthorized } from '../lib/errors.js';
import {
  EXPIRING_WINDOW_DAYS,
  MEMBER_FILTERS,
  createMembership,
  createPayment,
  loadMemberSummary,
  loadPlan,
  presentMember,
  renewalStart,
  statusCondition,
} from '../lib/members.js';
import * as v from '../lib/validate.js';

const router = Router();

const SORTS = {
  recent: 's.created_at DESC',
  name: 's.name ASC',
  ending: 's.plan_end ASC NULLS LAST',
  due: 's.due DESC',
};

function memberFields(b, { partial = false } = {}) {
  const f = {
    name: v.str(b.name, 'Name', { required: !partial, max: 120 }),
    phone: v.phone(b.phone, 'Mobile number', { required: !partial }),
    email: v.email(b.email, 'Email'),
    gender: v.oneOf(b.gender, 'Gender', ['male', 'female', 'other']),
    dob: v.date(b.dob, 'Date of birth'),
    address: v.str(b.address, 'Address', { max: 300 }),
    emergency_contact: v.str(b.emergency_contact, 'Emergency contact', { max: 120 }),
    joined_on: v.date(b.joined_on, 'Joining date'),
    trainer_id: v.int(b.trainer_id, 'Trainer', { min: 1 }),
    notes: v.str(b.notes, 'Notes', { max: 1000 }),
  };
  return f;
}

/** Optional { plan_id, start_date, discount, payment: { amount, method, note } } on create/renew. */
function planFields(b) {
  const planId = v.int(b.plan_id, 'Plan', { min: 1 });
  const p = b.payment || {};
  return {
    planId,
    startDate: v.date(b.start_date, 'Start date'),
    discount: v.int(b.discount, 'Discount', { min: 0, def: 0 }),
    payAmount: v.int(p.amount, 'Amount paid', { min: 0, def: 0 }),
    payMethod: v.oneOf(p.method, 'Payment method', ['cash', 'upi', 'card', 'bank'], { def: 'cash' }),
    payNote: v.str(p.note, 'Payment note', { max: 300 }),
  };
}

async function checkTrainer(db, gymId, trainerId) {
  if (!trainerId) return;
  const { rows } = await db.query('SELECT 1 FROM users WHERE id = $1 AND gym_id = $2', [trainerId, gymId]);
  if (!rows[0]) throw badRequest('Trainer not found.');
}

async function editMembership(db, { gymId, memberId, userId }, edit) {
  if (typeof edit !== 'object' || Array.isArray(edit) || !Object.hasOwn(edit, 'id')) {
    throw badRequest('Invalid membership edit.');
  }
  const expectedId = edit.id === null ? null : v.idParam(edit.id, 'Membership');
  const planId = Object.hasOwn(edit, 'plan_id') ? v.idParam(edit.plan_id, 'Plan') : null;
  const startDate = v.date(edit.start_date, 'Membership start date', { required: true });
  if (startDate !== edit.start_date || startDate < '0100-01-01' || new Date(startDate).toISOString().slice(0, 10) !== startDate) {
    throw badRequest('Enter a valid membership start date.');
  }

  const { rows: [current] } = await db.query(
    `SELECT * FROM memberships WHERE member_id = $1 AND gym_id = $2
       ORDER BY end_date DESC, id DESC LIMIT 1 FOR UPDATE`,
    [memberId, gymId],
  );
  if ((current?.id ?? null) !== expectedId) {
    throw conflict('This member’s plan changed. Reopen the member and try again.');
  }

  const plan = planId ? await loadPlan(db, gymId, planId) : null;
  if (plan && !plan.active) throw badRequest('Choose an active plan.');
  if (!plan && !current) throw badRequest('Choose a plan.');
  const discount = plan ? v.int(edit.discount, 'Discount', { min: 0, max: plan.price, def: 0 }) : current?.discount;
  const duration = plan ? plan.duration_days : daysBetween(current.start_date, current.end_date) + 1;
  const endDate = addDays(startDate, duration - 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) throw badRequest('Choose an earlier membership start date.');
  if (!current) {
    await createMembership(db, { gymId, memberId, plan, startDate, discount, userId });
    return;
  }

  const { rowCount: overtake } = await db.query(
    `SELECT 1 FROM memberships
       WHERE member_id = $1 AND gym_id = $2 AND id <> $3
         AND (end_date, id) > ($4::date, $3) LIMIT 1`,
    [memberId, gymId, current.id, endDate],
  );
  if (overtake) throw badRequest('Choose a start date that keeps this plan ending on or after the previous plan.');
  const price = plan?.price ?? current.price;
  await db.query(
    `UPDATE memberships SET plan_id = $2, plan_name = $3, start_date = $4, end_date = $5,
            price = $6, discount = $7, amount = $8 WHERE id = $1`,
    [current.id, plan?.id ?? current.plan_id, plan?.name ?? current.plan_name, startDate, endDate, price, discount, price - discount],
  );
}

// List with search, status filter, sorting and pagination.
router.get('/', requireSession, async (req, res) => {
  const today = todayIST();
  const status = v.oneOf(req.query.status, 'status', MEMBER_FILTERS, { def: 'all' });
  const sort = Object.hasOwn(SORTS, req.query.sort) ? SORTS[req.query.sort] : SORTS.recent;
  const search = v.str(req.query.search, 'search', { max: 100 });
  const { page, limit, offset } = v.page(req.query);

  const params = [req.session.uid, req.session.gid, today, req.session.ver];
  let where = statusCondition(status, '$3');
  if (search) {
    params.push(`%${search}%`);
    where += ` AND (s.name ILIKE $${params.length} OR s.phone LIKE $${params.length})`;
  }
  params.push(limit, offset);

  const { rows: [result] } = await query(
    `WITH gym_scope AS (
       ${activeGymScope('$4')}
     ), summaries AS MATERIALIZED (
       SELECT * FROM member_summary WHERE gym_id = (SELECT gym_id FROM gym_scope)
     ), counts AS (
       SELECT COUNT(*)::int AS "all",
              COUNT(*) FILTER (WHERE plan_end >= $3::date)::int AS active,
              COUNT(*) FILTER (WHERE plan_end BETWEEN $3::date AND $3::date + ${EXPIRING_WINDOW_DAYS})::int AS expiring,
              COUNT(*) FILTER (WHERE plan_end < $3::date)::int AS expired,
              COUNT(*) FILTER (WHERE due > 0)::int AS due,
              COUNT(*) FILTER (WHERE plan_end IS NULL)::int AS no_plan
         FROM summaries
     ), matches AS (
       SELECT s.* FROM summaries s WHERE ${where}
     ), page AS (
       SELECT s.*, u.name AS trainer_name
         FROM (
           SELECT s.* FROM matches s ORDER BY ${sort}, s.id DESC
           LIMIT $${params.length - 1} OFFSET $${params.length}
         ) s LEFT JOIN users u ON u.id = s.trainer_id
     )
     SELECT COALESCE((SELECT json_agg(s ORDER BY ${sort}, s.id DESC) FROM page s), '[]') AS items,
            (SELECT COUNT(*)::int FROM matches) AS total,
            (SELECT row_to_json(counts) FROM counts) AS counts
       FROM gym_scope`,
    params,
  );
  if (!result) throw unauthorized('This account is no longer active.');

  res.json({
    items: result.items.map((r) => presentMember(r, today)),
    total: result.total,
    page,
    limit,
    counts: result.counts,
  });
});

router.use(requireAuth);

// Create a member, optionally with a first plan and payment.
router.post('/', requireStaffAccess('manage_members'), async (req, res) => {
  const gymId = req.user.gymId;
  const today = todayIST();
  const f = memberFields(req.body || {});
  const pf = planFields(req.body || {});
  if (pf.payAmount > 0) assertStaffAccess(req.user, 'record_payments');

  const result = await tx(async (db) => {
    await checkTrainer(db, gymId, f.trainer_id);
    const { rows } = await db.query(
      `INSERT INTO members (gym_id, name, phone, email, gender, dob, address, emergency_contact, joined_on, trainer_id, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::date, $12::date), $10, $11)
       RETURNING id`,
      [gymId, f.name, f.phone, f.email, f.gender, f.dob, f.address, f.emergency_contact, f.joined_on, f.trainer_id, f.notes, today],
    );
    const memberId = rows[0].id;
    let membership = null;
    let payment = null;
    if (pf.planId) {
      const plan = await loadPlan(db, gymId, pf.planId);
      membership = await createMembership(db, {
        gymId, memberId, plan, startDate: pf.startDate || today, discount: pf.discount, userId: req.user.id,
      });
      if (pf.payAmount > 0) {
        payment = await createPayment(db, {
          gymId, memberId, membershipId: membership.id, amount: pf.payAmount, method: pf.payMethod,
          paidOn: today, note: pf.payNote, userId: req.user.id,
        });
      }
    }
    return { id: memberId, membership, payment };
  });

  res.status(201).json(result);
});

// Full profile: summary, plan history, payments, recent visits and messages.
router.get('/:id', async (req, res) => {
  const gymId = req.user.gymId;
  const id = v.idParam(req.params.id);
  const today = todayIST();
  const summary = await loadMemberSummary({ query }, gymId, id);

  const [memberships, payments, visits, messages, visitStats] = await Promise.all([
    query('SELECT * FROM memberships WHERE member_id = $1 AND gym_id = $2 ORDER BY end_date DESC, id DESC', [id, gymId]),
    query('SELECT * FROM payments WHERE member_id = $1 AND gym_id = $2 ORDER BY paid_on DESC, id DESC', [id, gymId]),
    query(
      `SELECT id, check_in_date, checked_in_at, source FROM attendance
        WHERE member_id = $1 AND gym_id = $2 ORDER BY check_in_date DESC LIMIT 60`,
      [id, gymId],
    ),
    query(
      `SELECT id, kind, channel, body, status, error, created_at FROM message_log
        WHERE member_id = $1 AND gym_id = $2 ORDER BY created_at DESC LIMIT 20`,
      [id, gymId],
    ),
    query(
      `SELECT COUNT(*) FILTER (WHERE check_in_date > $3::date - 30)::int AS last_30_days, COUNT(*)::int AS total
         FROM attendance WHERE member_id = $1 AND gym_id = $2`,
      [id, gymId, today],
    ),
  ]);

  res.json({
    member: presentMember(summary, today),
    memberships: memberships.rows,
    payments: payments.rows,
    visits: visits.rows,
    visitStats: visitStats.rows[0],
    messages: messages.rows,
    nextStart: renewalStart(summary.plan_end, today),
  });
});

router.put('/:id', requireStaffAccess('manage_members'), async (req, res) => {
  const gymId = req.user.gymId;
  const id = v.idParam(req.params.id);
  const f = memberFields(req.body || {});
  const edit = req.body?.membership;
  await tx(async (db) => {
    await checkTrainer(db, gymId, f.trainer_id);
    const { rowCount } = await db.query(
      `UPDATE members SET name = $3, phone = $4, email = $5, gender = $6, dob = $7, address = $8,
              emergency_contact = $9, joined_on = COALESCE($10::date, joined_on),
              trainer_id = CASE WHEN $13 THEN $11 ELSE trainer_id END, notes = $12
        WHERE id = $1 AND gym_id = $2`,
      [id, gymId, f.name, f.phone, f.email, f.gender, f.dob, f.address, f.emergency_contact, f.joined_on, f.trainer_id, f.notes,
        req.body?.trainer_id !== undefined],
    );
    if (!rowCount) throw notFound('Member');
    if (edit != null) await editMembership(db, { gymId, memberId: id, userId: req.user.id }, edit);
  });
  res.json({ id });
});

router.delete('/:id', requireRole('owner'), async (req, res) => {
  const id = v.idParam(req.params.id);
  const { rowCount } = await query('DELETE FROM members WHERE id = $1 AND gym_id = $2', [id, req.user.gymId]);
  if (!rowCount) throw notFound('Member');
  res.json({ ok: true });
});

// Renew or add a plan (with an optional payment in the same step).
router.post('/:id/memberships', requireStaffAccess('manage_members'), async (req, res) => {
  const gymId = req.user.gymId;
  const id = v.idParam(req.params.id);
  const today = todayIST();
  const pf = planFields(req.body || {});
  if (pf.payAmount > 0) assertStaffAccess(req.user, 'record_payments');
  if (!pf.planId) throw badRequest('Choose a plan.');

  const result = await tx(async (db) => {
    // Serialize renewal with edits before reading the latest membership.
    await db.query('SELECT id FROM members WHERE id = $1 AND gym_id = $2 FOR NO KEY UPDATE', [id, gymId]);
    const summary = await loadMemberSummary(db, gymId, id);
    const plan = await loadPlan(db, gymId, pf.planId);
    const membership = await createMembership(db, {
      gymId, memberId: id, plan, startDate: pf.startDate || renewalStart(summary.plan_end, today),
      discount: pf.discount, userId: req.user.id,
    });
    let payment = null;
    if (pf.payAmount > 0) {
      payment = await createPayment(db, {
        gymId, memberId: id, membershipId: membership.id, amount: pf.payAmount, method: pf.payMethod,
        paidOn: today, note: pf.payNote, userId: req.user.id,
      });
    }
    return { membership, payment };
  });

  res.status(201).json(result);
});

// Remove a plan entered by mistake (owner only). Linked payments stay but lose the link.
router.delete('/:id/memberships/:membershipId', requireRole('owner'), async (req, res) => {
  const id = v.idParam(req.params.id);
  const mid = v.idParam(req.params.membershipId, 'membershipId');
  const { rowCount } = await query('DELETE FROM memberships WHERE id = $1 AND member_id = $2 AND gym_id = $3', [mid, id, req.user.gymId]);
  if (!rowCount) throw notFound('Plan');
  res.json({ ok: true });
});

export default router;
