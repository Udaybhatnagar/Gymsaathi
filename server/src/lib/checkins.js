import { query } from '../db.js';

export const latestPlan = `LEFT JOIN LATERAL (
  SELECT plan_name, end_date AS plan_end
    FROM memberships
   WHERE member_id = m.id
   ORDER BY end_date DESC, id DESC LIMIT 1
) plan ON true`;

export async function recordCheckIn({ gym, member, date, source }) {
  const isQr = source === 'qr';
  const gymLookup = isQr ? "SELECT id FROM gyms WHERE slug = $1 AND platform_status = 'active'" : 'SELECT $1::int AS id';
  const memberLookup = isQr ? 'm.phone = $2' : 'm.id = $2';
  const { rows: [result] } = await query(
    `WITH gym_scope AS (${gymLookup}), selected_member AS (
       SELECT m.id, m.gym_id, m.name, plan.plan_end
         FROM gym_scope g JOIN members m ON m.gym_id = g.id
         ${latestPlan}
        WHERE ${memberLookup}
     ), inserted AS (
       INSERT INTO attendance (gym_id, member_id, check_in_date, source)
       SELECT gym_id, id, $3, $4 FROM selected_member
       ON CONFLICT (member_id, check_in_date) DO NOTHING RETURNING *
     )
     SELECT EXISTS (SELECT FROM gym_scope) AS gym_exists,
            (SELECT json_build_object('id', id, 'name', name, 'plan_end', plan_end) FROM selected_member) AS member,
            (SELECT row_to_json(inserted) FROM inserted) AS attendance`,
    [gym, member, date, source],
  );
  return result;
}
