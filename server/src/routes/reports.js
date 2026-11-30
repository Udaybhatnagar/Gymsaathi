import { Router } from 'express';
import { requireStaffAccess } from '../lib/staffAccess.js';
import { query } from '../db.js';
import { currentMonth, monthRange, today as todayIST } from '../lib/dates.js';
import * as v from '../lib/validate.js';

const router = Router();

// Monthly business report: money, members, renewals, attendance and enquiries.
router.get('/', requireStaffAccess('view_reports'), async (req, res) => {
  const gymId = req.user.gymId;
  const today = todayIST();
  const month = v.month(req.query.month, 'Month') || currentMonth();
  const { start, end } = monthRange(month);
  const until = end < today ? end : today; // do not count future days of the current month
  const p = [gymId, start, end];

  const [money, daily, members, sold, renewals, lapsed, visits, enquiries, sources, months] = await Promise.all([
    query(
      `SELECT method, SUM(amount)::int AS total, COUNT(*)::int AS count
         FROM payments WHERE gym_id = $1 AND paid_on BETWEEN $2::date AND $3::date GROUP BY method`,
      p,
    ),
    query(
      `SELECT d::date AS day,
              COALESCE((SELECT SUM(amount) FROM payments WHERE gym_id = $1 AND paid_on = d::date), 0)::int AS collection,
              (SELECT COUNT(*) FROM attendance WHERE gym_id = $1 AND check_in_date = d::date)::int AS checkins
         FROM generate_series($2::date, $3::date, interval '1 day') d ORDER BY d`,
      p,
    ),
    query('SELECT COUNT(*)::int AS joined FROM members WHERE gym_id = $1 AND joined_on BETWEEN $2::date AND $3::date', p),
    query(
      `SELECT plan_name, COUNT(*)::int AS count, SUM(amount)::int AS value
         FROM memberships WHERE gym_id = $1 AND start_date BETWEEN $2::date AND $3::date
        GROUP BY plan_name ORDER BY count DESC`,
      p,
    ),
    // A renewal = a plan starting this month for a member who already had an earlier plan.
    query(
      `SELECT COUNT(*)::int AS renewals
         FROM memberships m
        WHERE m.gym_id = $1 AND m.start_date BETWEEN $2::date AND $3::date
          AND EXISTS (SELECT 1 FROM memberships o WHERE o.member_id = m.member_id AND o.start_date < m.start_date)`,
      p,
    ),
    // Members whose last plan ended this month (before today) and who have not renewed.
    query(
      `SELECT s.id, s.name, s.phone, s.plan_name, s.plan_end
         FROM member_summary s
        WHERE s.gym_id = $1 AND s.plan_end BETWEEN $2::date AND $3::date AND s.plan_end < $4::date
        ORDER BY s.plan_end`,
      [gymId, start, until, today],
    ),
    query(
      `SELECT COUNT(*)::int AS total, COUNT(DISTINCT member_id)::int AS unique_members
         FROM attendance WHERE gym_id = $1 AND check_in_date BETWEEN $2::date AND $3::date`,
      p,
    ),
    query(
      `SELECT COUNT(*)::int AS created,
              COUNT(*) FILTER (WHERE status = 'joined')::int AS joined,
              COUNT(*) FILTER (WHERE status = 'lost')::int AS lost
         FROM enquiries WHERE gym_id = $1 AND created_at >= $2::date AND created_at < $3::date + 1`,
      p,
    ),
    query(
      `SELECT source, COUNT(*)::int AS count, COUNT(*) FILTER (WHERE status = 'joined')::int AS joined
         FROM enquiries WHERE gym_id = $1 AND created_at >= $2::date AND created_at < $3::date + 1
        GROUP BY source ORDER BY count DESC`,
      p,
    ),
    // Last 6 months of collection for the trend chart
    query(
      `SELECT to_char(m, 'YYYY-MM') AS month,
              COALESCE((SELECT SUM(amount) FROM payments
                         WHERE gym_id = $1 AND paid_on >= m::date AND paid_on < (m + interval '1 month')::date), 0)::int AS total
         FROM generate_series(date_trunc('month', $2::date) - interval '5 months', date_trunc('month', $2::date), interval '1 month') m
        ORDER BY m`,
      [gymId, start],
    ),
  ]);

  const byMethod = { cash: 0, upi: 0, card: 0, bank: 0 };
  let total = 0;
  let count = 0;
  for (const r of money.rows) {
    byMethod[r.method] = r.total;
    total += r.total;
    count += r.count;
  }
  const daysCounted = daily.rows.filter((r) => r.day <= until).length || 1;

  res.json({
    month,
    range: { start, end },
    collection: { total, count, byMethod, daily: daily.rows, months: months.rows },
    members: {
      joined: members.rows[0].joined,
      renewals: renewals.rows[0].renewals,
      plansSold: sold.rows,
      lapsed: lapsed.rows,
    },
    attendance: {
      total: visits.rows[0].total,
      unique_members: visits.rows[0].unique_members,
      avg_per_day: Math.round((visits.rows[0].total / daysCounted) * 10) / 10,
    },
    enquiries: { ...enquiries.rows[0], bySource: sources.rows },
  });
});

export default router;
