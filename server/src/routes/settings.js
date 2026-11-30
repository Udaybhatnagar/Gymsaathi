import { Router } from 'express';
import { query } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import { badRequest } from '../lib/errors.js';
import { assertStaffAccess } from '../lib/staffAccess.js';
import { loadGym, presentGym } from '../lib/gyms.js';
import { DEFAULT_TEMPLATES, DEFAULT_WA_TEMPLATES, MESSAGE_KINDS, VARIABLES, templatesFor, waTemplatesFor } from '../lib/messages.js';
import { sendTemplate } from '../lib/whatsapp.js';
import * as v from '../lib/validate.js';

const router = Router();

router.get('/', async (req, res) => {
  const gym = await loadGym({ query }, req.user.gymId);
  res.json({
    gym: presentGym(gym),
    templates: templatesFor(gym),
    defaultTemplates: DEFAULT_TEMPLATES,
    waTemplates: waTemplatesFor(gym),
    kinds: MESSAGE_KINDS,
    variables: VARIABLES,
  });
});

router.put('/gym', async (req, res) => {
  const b = req.body || {};
  const profileFields = {
    name: (value) => v.str(value, 'Gym name', { required: true, max: 120 }),
    phone: (value) => v.phone(value, 'Gym phone'),
    email: (value) => v.email(value, 'Gym email'),
    address: (value) => v.str(value, 'Address', { max: 300 }),
    city: (value) => v.str(value, 'City', { max: 80 }),
    gstin: (value) => {
      const gstin = v.str(value, 'GSTIN', { max: 15 });
      if (gstin && !/^[0-9A-Z]{15}$/i.test(gstin)) throw badRequest('GSTIN must be 15 letters and numbers.');
      return gstin?.toUpperCase() ?? null;
    },
  };
  const changes = Object.entries(profileFields).filter(([field]) => Object.hasOwn(b, field));
  const params = [req.user.gymId];
  const set = [];
  if (changes.length) {
    assertStaffAccess(req.user, 'edit_gym_details');
    for (const [field, parse] of changes) {
      params.push(parse(b[field]));
      set.push(`${field} = $${params.length}`);
    }
  }
  if (Object.hasOwn(b, 'upi_id')) {
    assertStaffAccess(req.user, 'change_upi_id');
    const upi = v.str(b.upi_id, 'UPI ID', { max: 100 });
    if (upi && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi)) throw badRequest('UPI ID should look like yourname@okhdfcbank.');
    params.push(upi);
    set.push(`upi_id = $${params.length}`);
  }
  if (!set.length) throw badRequest('Supply gym details or a UPI ID.');

  const { rows } = await query(
    `UPDATE gyms SET ${set.join(', ')} WHERE id = $1 RETURNING *`,
    params,
  );
  res.json({ gym: presentGym(rows[0]) });
});

router.put('/templates', requireRole('owner'), async (req, res) => {
  const input = req.body?.templates || {};
  const templates = {};
  for (const kind of Object.keys(DEFAULT_TEMPLATES)) {
    if (input[kind] !== undefined) templates[kind] = v.str(input[kind], `${kind} message`, { max: 1000 }) || '';
  }
  const { rows } = await query('UPDATE gyms SET templates = $2::jsonb WHERE id = $1 RETURNING *', [req.user.gymId, JSON.stringify(templates)]);
  res.json({ templates: templatesFor(rows[0]) });
});

router.put('/whatsapp', requireRole('owner'), async (req, res) => {
  const b = req.body || {};
  const mode = v.oneOf(b.whatsapp_mode, 'WhatsApp mode', ['link', 'api'], { required: true });
  const phoneNumberId = v.str(b.wa_phone_number_id, 'Phone number ID', { max: 40 });
  const token = v.str(b.wa_access_token, 'Access token', { max: 1000 });

  const wa = {};
  const input = b.wa_templates || {};
  for (const kind of Object.keys(DEFAULT_WA_TEMPLATES)) {
    const t = input[kind] || {};
    const params = Array.isArray(t.params) ? t.params : String(t.params || '').split(',');
    wa[kind] = {
      name: v.str(t.name, `${kind} template name`, { max: 120 }) || '',
      language: v.str(t.language, `${kind} language`, { max: 10 }) || 'en',
      params: params.map((p) => String(p).trim()).filter((p) => VARIABLES.includes(p)),
    };
  }

  const gym = await loadGym({ query }, req.user.gymId);
  const finalId = phoneNumberId ?? gym.wa_phone_number_id;
  const finalToken = token || gym.wa_access_token; // blank keeps the saved token
  if (mode === 'api' && (!finalId || !finalToken)) {
    throw badRequest('To turn on automatic mode, add the Phone number ID and Access token from Meta.');
  }

  const { rows } = await query(
    `UPDATE gyms SET whatsapp_mode = $2, wa_phone_number_id = $3, wa_access_token = $4, wa_templates = $5::jsonb
      WHERE id = $1 RETURNING *`,
    [req.user.gymId, mode, finalId, finalToken, JSON.stringify(wa)],
  );
  res.json({ gym: presentGym(rows[0]), waTemplates: waTemplatesFor(rows[0]) });
});

// Sends Meta's built-in "hello_world" template to check the connection.
router.post('/whatsapp/test', requireRole('owner'), async (req, res) => {
  const phone = v.phone(req.body?.phone, 'Test mobile number', { required: true });
  const gym = await loadGym({ query }, req.user.gymId);
  const r = await sendTemplate({ gym, phone, templateName: 'hello_world', language: 'en_US' });
  if (!r.ok) throw badRequest(r.error);
  res.json({ ok: true, id: r.id });
});

export default router;
