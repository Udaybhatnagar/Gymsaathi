import { Router } from 'express';
import { query } from '../db.js';
import { today as todayIST } from '../lib/dates.js';
import { HttpError, forbidden, notFound } from '../lib/errors.js';
import { DEMO_READ_ONLY, DEMO_SLUG } from '../lib/demo.js';
import { memberStatus } from '../lib/members.js';
import { recordCheckIn } from '../lib/checkins.js';
import { rateLimit } from '../lib/rateLimit.js';
import { recordPageView } from '../lib/websiteTraffic.js';
import * as v from '../lib/validate.js';

// Public pages and their website visit counter.
const router = Router();

router.post('/traffic', rateLimit(180, 60_000), async (req, res) => {
  await recordPageView(req.body ?? {});
  res.status(204).end();
});

async function gymBySlug(slug) {
  const { rows } = await query("SELECT id, name, slug, city, phone, upi_id FROM gyms WHERE slug = $1 AND platform_status = 'active'", [String(slug)]);
  if (!rows[0]) throw notFound('Gym');
  return rows[0];
}

router.get('/gyms/:slug', rateLimit(60, 60_000), async (req, res) => {
  const g = await gymBySlug(req.params.slug);
  const isDemo = g.slug === DEMO_SLUG;
  res.json({ name: g.name, slug: g.slug, city: g.city, phone: isDemo ? null : g.phone, upi_id: isDemo ? null : g.upi_id });
});

// Member types their mobile number on the gym's check-in screen.
router.post('/gyms/:slug/checkin', rateLimit(30, 60_000), async (req, res) => {
  if (req.params.slug === DEMO_SLUG) throw forbidden(DEMO_READ_ONLY);
  const phone = v.phone(req.body?.phone, 'Mobile number', { required: true });
  const today = todayIST();
  const { gym_exists, member, attendance } = await recordCheckIn({ gym: req.params.slug, member: phone, date: today, source: 'qr' });
  if (!gym_exists) throw notFound('Gym');
  if (!member) throw new HttpError(404, 'This number is not registered. Please ask the front desk.');

  res.json({
    name: member.name.trim().split(/\s+/)[0],
    already: !attendance,
    status: memberStatus(member.plan_end, today),
    plan_end: member.plan_end,
  });
});

export default router;
