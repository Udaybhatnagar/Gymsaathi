import { addDays } from './dates.js';
import { badRequest, notFound } from './errors.js';

export const EXPIRING_WINDOW_DAYS = 7;
export const DROPOUT_DAYS = 7;

/** 'active' | 'expiring' | 'expired' | 'no_plan' for a member's latest plan end date. */
export function memberStatus(planEnd, today) {
  if (!planEnd) return 'no_plan';
  if (planEnd < today) return 'expired';
  if (planEnd <= addDays(today, EXPIRING_WINDOW_DAYS)) return 'expiring';
  return 'active';
}

export const MEMBER_FILTERS = ['all', 'active', 'expiring', 'expired', 'due', 'no_plan'];

/** SQL condition on the member_summary alias `s` for a status filter. `t` is the placeholder for today. */
export function statusCondition(status, t) {
  switch (status) {
    case 'active':
      return `s.plan_end >= ${t}::date`;
    case 'expiring':
      return `s.plan_end BETWEEN ${t}::date AND ${t}::date + ${EXPIRING_WINDOW_DAYS}`;
    case 'expired':
      return `s.plan_end < ${t}::date`;
    case 'due':
      return `s.due > 0 AND ${t}::date IS NOT NULL`;
    case 'no_plan':
      return `s.plan_end IS NULL AND ${t}::date IS NOT NULL`;
    default:
      // Always true, but still uses the date parameter (PostgreSQL rejects unused parameters).
      return `${t}::date IS NOT NULL`;
  }
}

/** Shape a member_summary row for the API. */
export function presentMember(row, today) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    gender: row.gender,
    dob: row.dob,
    address: row.address,
    emergency_contact: row.emergency_contact,
    joined_on: row.joined_on,
    trainer_id: row.trainer_id,
    trainer_name: row.trainer_name ?? null,
    notes: row.notes,
    membership_id: row.membership_id,
    plan_id: row.current_plan_id,
    plan_name: row.plan_name,
    plan_start: row.plan_start,
    plan_end: row.plan_end,
    plan_price: row.plan_price,
    due: row.due,
    last_visit: row.last_visit,
    status: memberStatus(row.plan_end, today),
    created_at: row.created_at,
  };
}

export async function loadPlan(db, gymId, planId) {
  const { rows } = await db.query('SELECT * FROM plans WHERE id = $1 AND gym_id = $2', [planId, gymId]);
  if (!rows[0]) throw notFound('Plan');
  return rows[0];
}

/** A renewal starts the day after the current plan ends, or today if it already ended. */
export function renewalStart(planEnd, today) {
  if (planEnd && planEnd >= today) return addDays(planEnd, 1);
  return today;
}

export async function createMembership(db, { gymId, memberId, plan, startDate, discount = 0, userId }) {
  if (discount > plan.price) throw badRequest('Discount cannot be more than the plan price.');
  const endDate = addDays(startDate, plan.duration_days - 1);
  const { rows } = await db.query(
    `INSERT INTO memberships (gym_id, member_id, plan_id, plan_name, start_date, end_date, price, discount, amount, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [gymId, memberId, plan.id, plan.name, startDate, endDate, plan.price, discount, plan.price - discount, userId ?? null],
  );
  return rows[0];
}

export async function createPayment(db, { gymId, memberId, membershipId = null, amount, method, paidOn, note = null, userId }) {
  const seq = await db.query('UPDATE gyms SET receipt_seq = receipt_seq + 1 WHERE id = $1 RETURNING receipt_seq', [gymId]);
  const receiptNo = `R-${String(seq.rows[0].receipt_seq).padStart(5, '0')}`;
  const { rows } = await db.query(
    `INSERT INTO payments (gym_id, member_id, membership_id, amount, method, paid_on, receipt_no, note, received_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [gymId, memberId, membershipId, amount, method, paidOn, receiptNo, note, userId ?? null],
  );
  return rows[0];
}

export async function loadMemberSummary(db, gymId, memberId) {
  const { rows } = await db.query(
    `SELECT s.*, u.name AS trainer_name
       FROM member_summary s LEFT JOIN users u ON u.id = s.trainer_id
      WHERE s.id = $1 AND s.gym_id = $2`,
    [memberId, gymId],
  );
  if (!rows[0]) throw notFound('Member');
  return rows[0];
}