import { createHmac, randomBytes } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query, tx } from '../db.js';
import { today } from '../lib/dates.js';
import { DEMO_LOGIN, DEMO_SLUG } from '../lib/demo.js';
import { HttpError, badRequest, conflict, notFound, unauthorized } from '../lib/errors.js';
import { DEFAULT_PLANS, slugify } from '../lib/gyms.js';
import { rateLimit } from '../lib/rateLimit.js';
import { trafficReport } from '../lib/websiteTraffic.js';
import * as v from '../lib/validate.js';

const router = Router();
const PLANS = { basic: { name: 'Basic', price: 999 }, growth: { name: 'Growth', price: 1999 } };
const ACCESS = ['active', 'suspended', 'archived'];
const COOKIE = 'gs_platform';
const AUDIENCE = 'gymsaathi-platform';
const COOKIE_OPTIONS = { httpOnly: true, sameSite: 'strict', secure: config.isProd, path: '/api/admin' };
const SESSION_TTL = 8 * 60 * 60;
const enabled = Boolean(config.platformAdminEmail && /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(config.platformAdminPasswordHash || ''));
const sessionKey = enabled && createHmac('sha256', config.jwtSecret).update(AUDIENCE).update(config.platformAdminPasswordHash).digest();

router.use((req, res, next) => {
  if (!enabled) throw new HttpError(503, 'Platform admin has not been configured.');
  res.set('Cache-Control', 'no-store');
  if (!['GET', 'HEAD'].includes(req.method) && !req.is('application/json')) throw badRequest('Use a JSON request.');
  next();
});

router.post('/login', rateLimit(8, 15 * 60_000), async (req, res) => {
  const email = v.email(req.body?.email, 'Email', { required: true });
  const password = v.str(req.body?.password, 'Password', { required: true, max: 72 });
  const valid = Buffer.byteLength(password) <= 72 && await bcrypt.compare(password, config.platformAdminPasswordHash);
  if (!valid || email !== config.platformAdminEmail) throw unauthorized('Wrong admin email or password.');
  const token = jwt.sign({}, sessionKey, { subject: email, audience: AUDIENCE, expiresIn: SESSION_TTL });
  res.cookie(COOKIE, token, { ...COOKIE_OPTIONS, maxAge: SESSION_TTL * 1000 });
  res.json({ email });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE, COOKIE_OPTIONS);
  res.json({ ok: true });
});

router.use((req, _res, next) => {
  const cookie = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`));
  try {
    jwt.verify(cookie?.slice(COOKIE.length + 1), sessionKey, {
      algorithms: ['HS256'], subject: config.platformAdminEmail, audience: AUDIENCE,
    });
  } catch {
    throw unauthorized('Sign in to the platform admin panel.');
  }
  next();
});

router.get('/me', (_req, res) => res.json({ email: config.platformAdminEmail }));

router.get('/traffic', async (req, res) => {
  res.json(await trafficReport(req.query.range));
});

const gymSummary = `SELECT g.id, g.name, g.slug, g.city, g.plan_tier, g.platform_status, g.created_at,
        owner.name AS owner_name, COALESCE(owner.phone, g.phone) AS owner_phone, COALESCE(owner.email, g.email) AS owner_email,
        latest.period_end,
        COALESCE(unpaid.total, 0) AS amount_due, unpaid.due_on AS next_due_on,
        COALESCE(collected.total, 0) AS collected_this_month
      FROM gyms g
      LEFT JOIN LATERAL (
        SELECT name, phone, email FROM users WHERE gym_id = g.id AND role = 'owner' ORDER BY id LIMIT 1
      ) owner ON true
      LEFT JOIN LATERAL (
        SELECT period_end FROM platform_invoices WHERE gym_id = g.id ORDER BY period_start DESC LIMIT 1
      ) latest ON true
      LEFT JOIN LATERAL (
        SELECT SUM(amount) AS total, MIN(due_on) AS due_on FROM platform_invoices WHERE gym_id = g.id AND paid_on IS NULL
      ) unpaid ON true
      LEFT JOIN LATERAL (
        SELECT SUM(amount) AS total FROM platform_invoices WHERE gym_id = g.id AND paid_on BETWEEN $2::date AND $3::date
      ) collected ON true
      WHERE g.slug <> $1`;

function summaryParams() {
  const date = today();
  return [DEMO_SLUG, `${date.slice(0, 7)}-01`, date];
}

async function lockGym(db, id) {
  const { rows: [gym] } = await db.query('SELECT * FROM gyms WHERE id = $1 AND slug <> $2 FOR UPDATE', [id, DEMO_SLUG]);
  if (!gym) throw notFound('Gym');
  return gym;
}

async function ownerAccount(db, gymId) {
  const { rows: [owner] } = await db.query("SELECT id, email FROM users WHERE gym_id = $1 AND role = 'owner' ORDER BY id LIMIT 1", [gymId]);
  if (!owner) throw notFound('Gym owner');
  return owner;
}

function gymFields(body) {
  const email = v.email(body.email, 'Login email', { required: true });
  if (email === DEMO_LOGIN.email) throw badRequest('Choose a different login email.');
  return {
    gymName: v.str(body.gym_name, 'Gym name', { required: true, max: 120 }),
    ownerName: v.str(body.owner_name, 'Owner name', { required: true, max: 120 }),
    email,
    phone: v.phone(body.phone, 'Mobile number', { required: true }),
    city: v.str(body.city, 'City', { max: 80 }),
    plan: v.oneOf(body.plan_tier, 'Plan', Object.keys(PLANS), { required: true }),
  };
}

function dateField(value, label) {
  const date = v.date(value, label, { required: true });
  if (date !== value || date < '1900-01-01' || date > '9998-12-31' || new Date(date).toISOString().slice(0, 10) !== date) {
    throw badRequest(`Enter a valid ${label.toLowerCase()}.`);
  }
  return date;
}

function invoiceDates(body) {
  const start = dateField(body.period_start, 'Billing start date');
  const due = body.due_on ? dateField(body.due_on, 'Payment due date') : start;
  if (due < start) throw badRequest('Payment due date must be on or after the billing start date.');
  return { start, due };
}

async function insertInvoice(db, gymId, plan, { start, due }) {
  const { rows: [invoice] } = await db.query(
    `INSERT INTO platform_invoices (gym_id, plan_tier, period_start, period_end, due_on, amount)
       VALUES ($1, $2, $3::date, ($3::date + INTERVAL '1 month')::date - 1, $4, $5)
       RETURNING *`,
    [gymId, plan, start, due, PLANS[plan].price],
  );
  return invoice;
}

async function temporaryPassword() {
  const password = randomBytes(16).toString('base64url');
  return { password, hash: await bcrypt.hash(password, 10) };
}

router.get('/gyms', async (_req, res) => {
  const params = summaryParams();
  const { rows } = await query(`${gymSummary} ORDER BY g.created_at DESC, g.id DESC`, params);
  res.json({ gyms: rows, plans: PLANS, app_url: config.appUrl, today: params[2] });
});

router.get('/gyms/:id', async (req, res) => {
  const id = v.idParam(req.params.id);
  const { rows: [gym] } = await query(`${gymSummary} AND g.id = $4`, [...summaryParams(), id]);
  if (!gym) throw notFound('Gym');
  const { rows: invoices } = await query('SELECT * FROM platform_invoices WHERE gym_id = $1 ORDER BY period_start DESC', [id]);
  res.json({ gym, invoices });
});

router.post('/gyms', async (req, res) => {
  const body = req.body || {};
  const fields = gymFields(body);
  const dates = invoiceDates(body);
  const customSlug = v.str(body.qr_slug, 'QR link name', { max: 64 })?.toLowerCase();
  if (customSlug && (customSlug === DEMO_SLUG || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(customSlug))) {
    throw badRequest('Choose a QR link name with letters, numbers or single hyphens.');
  }
  const slug = customSlug || slugify(fields.gymName);
  const credentials = await temporaryPassword();
  const id = await tx(async (db) => {
    const { rows: [gym] } = await db.query(
      'INSERT INTO gyms (name, slug, phone, email, city, plan_tier) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [fields.gymName, slug, fields.phone, fields.email, fields.city, fields.plan],
    );
    await db.query(
      `INSERT INTO users (gym_id, name, email, phone, password_hash, role, must_change_password)
       VALUES ($1, $2, $3, $4, $5, 'owner', true)`,
      [gym.id, fields.ownerName, fields.email, fields.phone, credentials.hash],
    );
    await db.query(
      `INSERT INTO plans (gym_id, name, duration_days, price)
       SELECT $1, name, duration_days, price FROM json_to_recordset($2::json) AS p(name text, duration_days integer, price integer)`,
      [gym.id, JSON.stringify(DEFAULT_PLANS)],
    );
    await insertInvoice(db, gym.id, fields.plan, dates);
    return gym.id;
  });
  res.status(201).json({ id, slug, credentials: { email: fields.email, password: credentials.password } });
});

router.put('/gyms/:id', async (req, res) => {
  const id = v.idParam(req.params.id);
  const fields = gymFields(req.body || {});
  await tx(async (db) => {
    await lockGym(db, id);
    const owner = await ownerAccount(db, id);
    await db.query('UPDATE gyms SET name = $2, phone = $3, email = $4, city = $5, plan_tier = $6 WHERE id = $1',
      [id, fields.gymName, fields.phone, fields.email, fields.city, fields.plan]);
    await db.query(
      `UPDATE users SET name = $2, email = $3, phone = $4,
          auth_version = auth_version + CASE WHEN lower(email) <> $3 THEN 1 ELSE 0 END WHERE id = $1`,
      [owner.id, fields.ownerName, fields.email, fields.phone],
    );
  });
  res.json({ ok: true });
});

router.patch('/gyms/:id/access', async (req, res) => {
  const id = v.idParam(req.params.id);
  const status = v.oneOf(req.body?.status, 'Access', ACCESS, { required: true });
  await tx(async (db) => {
    const gym = await lockGym(db, id);
    if (status === gym.platform_status) return;
    if (status === 'active' && !Object.hasOwn(PLANS, gym.plan_tier)) {
      throw badRequest('Choose a subscription plan before restoring access.');
    }
    await db.query('UPDATE gyms SET platform_status = $2 WHERE id = $1', [id, status]);
    await db.query('UPDATE users SET auth_version = auth_version + 1 WHERE gym_id = $1', [id]);
  });
  res.json({ ok: true });
});

router.post('/gyms/:id/reset-password', async (req, res) => {
  const id = v.idParam(req.params.id);
  const credentials = await temporaryPassword();
  const email = await tx(async (db) => {
    const gym = await lockGym(db, id);
    if (gym.platform_status === 'archived') throw badRequest('Restore this gym before resetting the owner password.');
    const owner = await ownerAccount(db, id);
    await db.query(
      'UPDATE users SET password_hash = $2, must_change_password = true, auth_version = auth_version + 1 WHERE id = $1',
      [owner.id, credentials.hash],
    );
    return owner.email;
  });
  res.json({ credentials: { email, password: credentials.password } });
});

router.post('/gyms/:id/invoices', async (req, res) => {
  const id = v.idParam(req.params.id);
  const dates = invoiceDates(req.body || {});
  const invoice = await tx(async (db) => {
    const gym = await lockGym(db, id);
    if (gym.platform_status === 'archived') throw badRequest('Restore this gym before starting a billing period.');
    if (!Object.hasOwn(PLANS, gym.plan_tier)) throw badRequest('Choose a subscription plan first.');
    const { rows: [latest] } = await db.query('SELECT period_end FROM platform_invoices WHERE gym_id = $1 ORDER BY period_start DESC LIMIT 1', [id]);
    if (latest && dates.start <= latest.period_end) throw conflict('Start this period after the previous one ends.');
    return insertInvoice(db, id, gym.plan_tier, dates);
  });
  res.status(201).json({ invoice });
});

router.patch('/gyms/:id/invoices/:invoiceId/payment', async (req, res) => {
  const id = v.idParam(req.params.id);
  const invoiceId = v.idParam(req.params.invoiceId, 'Invoice');
  const paidOn = dateField(req.body?.paid_on, 'Payment date');
  if (paidOn > today()) throw badRequest('Payment date cannot be in the future.');
  const method = v.oneOf(req.body?.paid_method, 'Payment method', ['cash', 'upi', 'card', 'bank'], { required: true });
  const reference = v.str(req.body?.reference, 'Reference', { max: 120 });
  const { rows: [invoice] } = await query(
    `UPDATE platform_invoices SET paid_on = $3, paid_method = $4, reference = $5
       WHERE gym_id = $1 AND id = $2 AND paid_on IS NULL RETURNING *`,
    [id, invoiceId, paidOn, method, reference],
  );
  if (!invoice) {
    const { rowCount } = await query('SELECT 1 FROM platform_invoices WHERE gym_id = $1 AND id = $2', [id, invoiceId]);
    if (!rowCount) throw notFound('Invoice');
    throw conflict('This payment has already been recorded.');
  }
  res.json({ invoice });
});

export default router;
