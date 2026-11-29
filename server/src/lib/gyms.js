import { randomBytes } from 'node:crypto';
import { notFound } from './errors.js';
import { config } from '../config.js';
import { DEMO_SLUG } from './demo.js';

export async function loadGym(db, gymId) {
  const { rows } = await db.query('SELECT * FROM gyms WHERE id = $1', [gymId]);
  if (!rows[0]) throw notFound('Gym');
  return rows[0];
}

/** Gym fields that are safe to send to the browser (never the WhatsApp token). */
export function presentGym(g) {
  return {
    id: g.id,
    name: g.name,
    slug: g.slug,
    is_demo: g.slug === DEMO_SLUG,
    app_url: config.appUrl,
    phone: g.phone,
    email: g.email,
    address: g.address,
    city: g.city,
    upi_id: g.upi_id,
    gstin: g.gstin,
    whatsapp_mode: g.whatsapp_mode,
    wa_phone_number_id: g.wa_phone_number_id,
    wa_connected: Boolean(g.wa_phone_number_id && g.wa_access_token),
    plan_tier: g.plan_tier,
    created_at: g.created_at,
  };
}

export function slugify(name) {
  const base = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = randomBytes(5).toString('hex');
  return `${base || 'gym'}-${suffix}`;
}

export const DEFAULT_PLANS = [
  { name: 'Monthly', duration_days: 30, price: 1000 },
  { name: 'Quarterly', duration_days: 90, price: 2700 },
  { name: 'Half-yearly', duration_days: 180, price: 5000 },
  { name: 'Yearly', duration_days: 365, price: 9000 },
];
