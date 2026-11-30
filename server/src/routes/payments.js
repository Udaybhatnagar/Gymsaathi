import { Router } from 'express';
import { query, tx } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { requireStaffAccess } from '../lib/staffAccess.js';
import { today as todayIST, monthRange, currentMonth } from '../lib/dates.js';
import { badRequest, notFound } from '../lib/errors.js';
import { createPayment, loadMemberSummary } from '../lib/members.js';
import { loadGym, presentGym } from '../lib/gyms.js';
import * as v from '../lib/validate.js';

const router = Router();
const METHODS = ['cash', 'upi', 'card', 'bank'];

router.get('/', async (req, res) => {
  const gymId = req.user.gymId;
  const month = monthRange(currentMonth());
  const from = v.date(req.query.from, 'From') || month.start;
  const to = v.date(req.query.to, 'To') || todayIST();
  const method = v.oneOf(req.query.method, 'Method', METHODS);
  const search = v.str(req.query.search, 'search', { max: 100 });
  const { page, limit, offset } = v.page(req.query);

  const params = [gymId, from, to];
  let where = 'p.gym_id = $1 AND p.paid_on BETWEEN $2::date AND $3::date';
  if (method) {
    params.push(method);
    where += ` AND p.method = $${params.length}`;
  }
  if (search) {
    params.push(`%${search}%`);
    where += ` AND (m.name ILIKE $${params.length} OR m.phone LIKE $${params.length} OR p.receipt_no ILIKE $${params.length})`;
  }

  const totalsSql = `SELECT p.method, SUM(p.amount)::int AS total, COUNT(*)::int AS count
                       FROM payments p JOIN members m ON m.id = p.member_id WHERE ${where} GROUP BY p.method`;
  const listParams = [...params, limit, offset];

  const [list, totals] = await Promise.all([
    query(
      `SELECT p.*, m.name AS member_name, m.phone AS member_phone, ms.plan_name, u.name AS received_by_name,
              COUNT(*) OVER () AS total_count
         FROM payments p
         JOIN members m ON m.id = p.member_id
         LEFT JOIN memberships ms ON ms.id = p.membership_id
         LEFT JOIN users u ON u.id = p.received_by
        WHERE ${where}
        ORDER BY p.paid_on DESC, p.id DESC
        LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams,
    ),
    query(totalsSql, params),
  ]);

  const byMethod = { cash: 0, upi: 0, card: 0, bank: 0 };
  let total = 0;
  let count = 0;
  for (const r of totals.rows) {
    byMethod[r.method] = r.total;
    total += r.total;
    count += r.count;
  }

  res.json({
    items: list.rows,
    total: list.rows[0]?.total_count ?? 0,
    page,
    limit,
    from,
    to,
    summary: { total, count, byMethod },
  });
});

router.post('/', requireStaffAccess('record_payments'), async (req, res) => {
  const gymId = req.user.gymId;
  const b = req.body || {};
  const memberId = v.int(b.member_id, 'Member', { required: true, min: 1 });
  const amount = v.int(b.amount, 'Amount', { required: true, min: 1, max: 10000000 });
  const method = v.oneOf(b.method, 'Payment method', METHODS, { required: true });
  const paidOn = v.date(b.paid_on, 'Payment date') || todayIST();
  const note = v.str(b.note, 'Note', { max: 300 });
  let membershipId = v.int(b.membership_id, 'Plan', { min: 1 });

  const payment = await tx(async (db) => {
    const summary = await loadMemberSummary(db, gymId, memberId);
    if (membershipId) {
      const { rows } = await db.query('SELECT 1 FROM memberships WHERE id = $1 AND member_id = $2', [membershipId, memberId]);
      if (!rows[0]) throw badRequest('That plan does not belong to this member.');
    } else {
      membershipId = summary.membership_id;
    }
    return createPayment(db, { gymId, memberId, membershipId, amount, method, paidOn, note, userId: req.user.id });
  });

  res.status(201).json(payment);
});

// Everything needed to print or share a receipt.
router.get('/:id', async (req, res) => {
  const gymId = req.user.gymId;
  const id = v.idParam(req.params.id);
  const { rows } = await query(
    `SELECT p.*, m.name AS member_name, m.phone AS member_phone,
            ms.plan_name, ms.start_date, ms.end_date, ms.price AS plan_price, ms.discount, ms.amount AS plan_amount,
            u.name AS received_by_name
       FROM payments p
       JOIN members m ON m.id = p.member_id
       LEFT JOIN memberships ms ON ms.id = p.membership_id
       LEFT JOIN users u ON u.id = p.received_by
      WHERE p.id = $1 AND p.gym_id = $2`,
    [id, gymId],
  );
  if (!rows[0]) throw notFound('Payment');
  const summary = await loadMemberSummary({ query }, gymId, rows[0].member_id);
  const gym = await loadGym({ query }, gymId);
  res.json({ payment: rows[0], balance_due: summary.due, gym: presentGym(gym) });
});

router.delete('/:id', requireRole('owner'), async (req, res) => {
  const id = v.idParam(req.params.id);
  const { rowCount } = await query('DELETE FROM payments WHERE id = $1 AND gym_id = $2', [id, req.user.gymId]);
  if (!rowCount) throw notFound('Payment');
  res.json({ ok: true });
});

export default router;
