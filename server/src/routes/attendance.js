import { Router } from 'express';
import { query } from '../db.js';
import { today as todayIST, addDays } from '../lib/dates.js';
import { notFound, unauthorized } from '../lib/errors.js';
import { activeGymScope, requireAuth, requireSession } from '../middleware/auth.js';
import { requireStaffAccess } from '../lib/staffAccess.js';
import { latestPlan, recordCheckIn } from '../lib/checkins.js';
import { memberStatus } from '../lib/members.js';
import * as v from '../lib/validate.js';

const router = Router();
const hourInIST = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });

router.get('/', requireSession, async (req, res) => {
  const today = todayIST();
  const date = v.date(req.query.date, 'Date') || today;

  const { rows: [day] } = await query(
    `WITH gym_scope AS (
       ${activeGymScope('$4')}
     ), visits AS MATERIALIZED (
       SELECT id, member_id, check_in_date, checked_in_at, source
         FROM attendance WHERE gym_id = (SELECT gym_id FROM gym_scope)
          AND check_in_date BETWEEN $3::date - 6 AND $3::date
     ), list AS (
       SELECT a.id, a.checked_in_at, a.source, m.id AS member_id, m.name, m.phone, plan.plan_name, plan.plan_end
         FROM visits a JOIN members m ON m.id = a.member_id
         ${latestPlan}
        WHERE a.check_in_date = $3::date
     ), totals AS (
       SELECT check_in_date, COUNT(*)::int AS count FROM visits GROUP BY check_in_date
     ), week AS (
       SELECT d::date AS day, COALESCE(t.count, 0) AS count
         FROM generate_series($3::date - 6, $3::date, interval '1 day') d
         LEFT JOIN totals t ON t.check_in_date = d::date
     )
     SELECT COALESCE((SELECT json_agg(list ORDER BY checked_in_at DESC, id DESC) FROM list), '[]') AS items,
            (SELECT json_agg(week ORDER BY day) FROM week) AS week
       FROM gym_scope`,
    [req.session.uid, req.session.gid, date, req.session.ver],
  );
  if (!day) throw unauthorized('This account is no longer active.');

  // Busy hours (IST) for the chosen day
  const hours = {};
  for (const r of day.items) {
    const h = hourInIST.format(new Date(r.checked_in_at));
    hours[h] = (hours[h] || 0) + 1;
  }

  res.json({
    date,
    count: day.items.length,
    items: day.items.map((r) => ({ ...r, status: memberStatus(r.plan_end, today) })),
    week: day.week,
    hours,
    weekStart: addDays(date, -6),
  });
});

// Front-desk check-in
router.post('/', requireAuth, requireStaffAccess('manage_attendance'), async (req, res) => {
  const gymId = req.user.gymId;
  const today = todayIST();
  const memberId = v.int(req.body?.member_id, 'Member', { required: true, min: 1 });

  const { member, attendance } = await recordCheckIn({ gym: gymId, member: memberId, date: today, source: 'desk' });
  if (!member) throw notFound('Member');
  res.status(attendance ? 201 : 200).json({
    already: !attendance,
    attendance,
    member: { ...member, status: memberStatus(member.plan_end, today) },
  });
});

router.delete('/:id', requireAuth, requireStaffAccess('manage_attendance'), async (req, res) => {
  const id = v.idParam(req.params.id);
  const { rowCount } = await query('DELETE FROM attendance WHERE id = $1 AND gym_id = $2', [id, req.user.gymId]);
  if (!rowCount) throw notFound('Check-in');
  res.json({ ok: true });
});

export default router;
