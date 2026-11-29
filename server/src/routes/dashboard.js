import { Router } from 'express';
import { query } from '../db.js';
import { requireSession } from '../middleware/auth.js';
import { unauthorized } from '../lib/errors.js';
import { addDays, today as todayIST } from '../lib/dates.js';
import { DROPOUT_DAYS, EXPIRING_WINDOW_DAYS, memberStatus } from '../lib/members.js';

const router = Router();

router.get('/', requireSession, async (req, res) => {
  const today = todayIST();
  const monthStart = `${today.slice(0, 7)}-01`;

  // Scope every calculation to a currently active account and reuse the same member
  // summaries for the counts, renewal reminders, dropouts and recent check-ins.
  const { rows: [dashboard] } = await query(
    `WITH gym_scope AS (
       SELECT gym_id FROM users WHERE id = $1 AND gym_id = $2 AND active
     ), summaries AS MATERIALIZED (
       SELECT id, name, phone, trainer_id, joined_on, plan_end, plan_start, plan_name,
              current_plan_id, plan_price, due, last_visit
         FROM member_summary WHERE gym_id = (SELECT gym_id FROM gym_scope)
     ), member_counts AS (
       SELECT COUNT(*) FILTER (WHERE plan_end >= $3::date)::int AS active,
              COUNT(*) FILTER (WHERE joined_on >= $4::date)::int AS new_this_month,
              COUNT(*) FILTER (WHERE plan_end BETWEEN $3::date AND $3::date + ${EXPIRING_WINDOW_DAYS})::int AS expiring,
              COUNT(*) FILTER (WHERE plan_end < $3::date)::int AS expired,
              COUNT(*)::int AS total
         FROM summaries
     ), month_payments AS (
       SELECT paid_on, method, SUM(amount)::int AS total
         FROM payments
        WHERE gym_id = (SELECT gym_id FROM gym_scope) AND paid_on BETWEEN $4::date AND $3::date
        GROUP BY paid_on, method
     ), daily AS (
       SELECT d::date AS day, COALESCE(SUM(p.total), 0)::int AS total
         FROM generate_series($4::date, $3::date, interval '1 day') d
         LEFT JOIN month_payments p ON p.paid_on = d::date
        GROUP BY d
     ), ended AS (
       SELECT member_id, MAX(end_date) AS end_date
         FROM memberships
        WHERE gym_id = (SELECT gym_id FROM gym_scope) AND end_date BETWEEN $3::date - 30 AND $3::date - 1
        GROUP BY member_id
     ), renewal AS (
       SELECT COUNT(*)::int AS ended,
              COUNT(*) FILTER (WHERE EXISTS (
                SELECT 1 FROM memberships n WHERE n.member_id = e.member_id AND n.end_date > e.end_date
              ))::int AS renewed
         FROM ended e
     ), leads AS (
       SELECT COUNT(*) FILTER (WHERE status IN ('new', 'follow_up'))::int AS open,
              COUNT(*) FILTER (WHERE status IN ('new', 'follow_up') AND next_follow_up <= $3::date)::int AS due_today,
              COUNT(*) FILTER (WHERE status = 'joined' AND updated_at >= $4::date)::int AS joined_this_month
         FROM enquiries WHERE gym_id = (SELECT gym_id FROM gym_scope)
     ), today_visits AS (
       SELECT id, member_id, checked_in_at, source FROM attendance
        WHERE gym_id = (SELECT gym_id FROM gym_scope) AND check_in_date = $3::date
     ), recent AS (
       SELECT a.id, a.checked_in_at, a.source, s.id AS member_id, s.name, s.plan_name, s.plan_end, u.name AS trainer_name
         FROM (SELECT * FROM today_visits ORDER BY checked_in_at DESC, id DESC LIMIT 8) a
         JOIN summaries s ON s.id = a.member_id
         LEFT JOIN users u ON u.id = s.trainer_id
     ), to_collect AS (
       SELECT s.id, s.name, s.phone, s.plan_name, s.plan_end, s.due, COALESCE(p.price, s.plan_price) AS renewal_price
         FROM summaries s
         LEFT JOIN plans p ON p.id = s.current_plan_id AND p.active
        WHERE s.plan_end BETWEEN $3::date AND $3::date + ${EXPIRING_WINDOW_DAYS} OR s.due > 0
     ), dropouts AS (
       SELECT id, name, phone, plan_name, plan_end, last_visit
         FROM summaries
        WHERE plan_end >= $3::date
          AND (last_visit < $3::date - ${DROPOUT_DAYS}
               OR (last_visit IS NULL AND plan_start <= $3::date - ${DROPOUT_DAYS}))
        ORDER BY last_visit ASC NULLS FIRST, id LIMIT 10
     )
     SELECT (SELECT row_to_json(m) FROM member_counts m) AS members,
            (SELECT json_object_agg(method, total) FROM month_payments WHERE paid_on = $3::date) AS today_payments,
            (SELECT json_agg(daily ORDER BY day) FROM daily) AS daily,
            (SELECT row_to_json(renewal) FROM renewal) AS renewal,
            (SELECT row_to_json(leads) FROM leads) AS enquiries,
            (SELECT COUNT(*)::int FROM today_visits) AS checkins,
            COALESCE((SELECT json_agg(recent ORDER BY checked_in_at DESC, id DESC) FROM recent), '[]') AS recent,
            COALESCE((SELECT json_agg(to_collect ORDER BY plan_end ASC NULLS LAST, id) FROM to_collect), '[]') AS to_collect,
            COALESCE((SELECT json_agg(dropouts ORDER BY last_visit ASC NULLS FIRST, id) FROM dropouts), '[]') AS dropouts
       FROM gym_scope`,
    [req.session.uid, req.session.gid, today, monthStart],
  );
  if (!dashboard) throw unauthorized('This account is no longer active.');

  const byMethod = { cash: 0, upi: 0, card: 0, bank: 0, ...dashboard.today_payments };
  const todayTotal = Object.values(byMethod).reduce((a, b) => a + b, 0);
  const monthTotal = dashboard.daily.reduce((a, r) => a + r.total, 0);
  const { ended, renewed } = dashboard.renewal;

  const collectList = dashboard.to_collect.map((r) => ({
    ...r,
    status: memberStatus(r.plan_end, today),
    amount: r.due > 0 ? r.due : r.renewal_price || 0,
  }));

  res.json({
    today,
    members: dashboard.members,
    collection: { today: todayTotal, byMethod, month: monthTotal, daily: dashboard.daily },
    renewal: { ended, renewed, rate: ended ? Math.round((renewed / ended) * 100) : null },
    enquiries: dashboard.enquiries,
    checkins: { today: dashboard.checkins, recent: dashboard.recent },
    toCollect: {
      amount: collectList.reduce((a, r) => a + r.amount, 0),
      count: collectList.length,
      members: collectList,
    },
    dropouts: dashboard.dropouts.map((r) => ({
      ...r,
      days_away: r.last_visit ? Math.round((Date.parse(today) - Date.parse(r.last_visit)) / 86400000) : null,
    })),
    windows: { expiringDays: EXPIRING_WINDOW_DAYS, dropoutDays: DROPOUT_DAYS, weekEnd: addDays(today, EXPIRING_WINDOW_DAYS) },
  });
});

export default router;
