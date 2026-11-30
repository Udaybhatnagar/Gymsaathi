import { Router } from 'express';
import { query } from '../db.js';
import { today as todayIST } from '../lib/dates.js';
import { assertStaffAccess } from '../lib/staffAccess.js';
import { badRequest, notFound } from '../lib/errors.js';
import { loadGym } from '../lib/gyms.js';
import { MESSAGE_KINDS, enquiryVars, memberVars, render, templatesFor, waLink, waTemplatesFor } from '../lib/messages.js';
import { sendTemplate } from '../lib/whatsapp.js';
import * as v from '../lib/validate.js';

const router = Router();
const KINDS = Object.keys(MESSAGE_KINDS);

/**
 * Work out who gets which message text.
 * Body: { kind, member_ids?: number[], enquiry_id?: number, payment_id?: number, text?: string }
 */
async function buildMessages(gymId, b) {
  const kind = v.oneOf(b.kind, 'Message type', KINDS, { required: true });
  const gym = await loadGym({ query }, gymId);
  const today = todayIST();
  const templates = templatesFor(gym);
  const customText = v.str(b.text, 'Message', { max: 1000 });
  const text = kind === 'custom' || customText ? customText : templates[kind];
  if (!text) throw badRequest('Write a message first.');

  if (b.enquiry_id) {
    const id = v.int(b.enquiry_id, 'Enquiry', { min: 1 });
    const { rows } = await query('SELECT * FROM enquiries WHERE id = $1 AND gym_id = $2', [id, gymId]);
    if (!rows[0]) throw notFound('Enquiry');
    const vars = enquiryVars(gym, rows[0]);
    const body = render(text, vars);
    return { gym, kind, messages: [{ enquiry_id: id, member_id: null, name: rows[0].name, phone: rows[0].phone, body, vars, link: waLink(rows[0].phone, body) }] };
  }

  let payment = null;
  let memberIds = Array.isArray(b.member_ids) ? b.member_ids.map((x) => v.int(x, 'Member', { min: 1 })) : [];
  if (b.payment_id) {
    const pid = v.int(b.payment_id, 'Payment', { min: 1 });
    const { rows } = await query('SELECT * FROM payments WHERE id = $1 AND gym_id = $2', [pid, gymId]);
    if (!rows[0]) throw notFound('Payment');
    payment = rows[0];
    memberIds = [payment.member_id];
  }
  if (!memberIds.length) throw badRequest('Choose at least one member.');
  if (memberIds.length > 500) throw badRequest('You can message up to 500 members at once.');

  const { rows } = await query(
    `SELECT s.*, COALESCE(p.price, s.plan_price) AS renewal_price
       FROM member_summary s LEFT JOIN plans p ON p.id = s.current_plan_id AND p.active
      WHERE s.gym_id = $1 AND s.id = ANY($2::int[])
      ORDER BY s.plan_end ASC NULLS LAST, s.name`,
    [gymId, memberIds],
  );
  const messages = rows.map((m) => {
    const vars = memberVars(gym, m, { today, payment });
    const body = render(text, vars);
    return { member_id: m.id, enquiry_id: null, name: m.name, phone: m.phone, body, vars, link: waLink(m.phone, body) };
  });
  return { gym, kind, messages };
}

// Free mode: returns ready-to-open wa.me links. Nothing is sent from the server.
router.post('/prepare', async (req, res) => {
  if (req.body?.enquiry_id) assertStaffAccess(req.user, 'manage_leads');
  const { kind, messages } = await buildMessages(req.user.gymId, req.body || {});
  res.json({ kind, items: messages.map(({ vars, ...m }) => m) });
});

// Called when the owner actually opens a link, so the member's history shows it.
router.post('/log', async (req, res) => {
  const b = req.body || {};
  const kind = v.oneOf(b.kind, 'Message type', KINDS, { required: true });
  const phone = v.phone(b.phone, 'Phone', { required: true });
  const body = v.str(b.body, 'Message', { required: true, max: 2000 });
  const memberId = v.int(b.member_id, 'Member', { min: 1 });
  const enquiryId = v.int(b.enquiry_id, 'Enquiry', { min: 1 });
  if (enquiryId) assertStaffAccess(req.user, 'manage_leads');
  if (memberId) {
    const m = await query('SELECT 1 FROM members WHERE id = $1 AND gym_id = $2', [memberId, req.user.gymId]);
    if (!m.rows[0]) throw notFound('Member');
  }
  if (enquiryId) {
    const e = await query('SELECT 1 FROM enquiries WHERE id = $1 AND gym_id = $2', [enquiryId, req.user.gymId]);
    if (!e.rows[0]) throw notFound('Enquiry');
  }
  await query(
    `INSERT INTO message_log (gym_id, member_id, enquiry_id, kind, channel, phone, body, status, sent_by)
     VALUES ($1, $2, $3, $4, 'link', $5, $6, 'opened', $7)`,
    [req.user.gymId, memberId, enquiryId, kind, phone, body, req.user.id],
  );
  res.status(201).json({ ok: true });
});

// Automatic mode: sends approved templates through the WhatsApp Cloud API.
router.post('/send', async (req, res) => {
  if (req.body?.enquiry_id) assertStaffAccess(req.user, 'manage_leads');
  const { gym, kind, messages } = await buildMessages(req.user.gymId, req.body || {});
  if (gym.whatsapp_mode !== 'api') throw badRequest('Automatic sending is off. Turn it on in Settings → WhatsApp, or use the free links.');
  const tpl = waTemplatesFor(gym)[kind];
  if (!tpl?.name) throw badRequest(`Set the approved Meta template name for "${MESSAGE_KINDS[kind].label}" in Settings → WhatsApp.`);

  const results = [];
  for (const m of messages) {
    const r = await sendTemplate({ gym, phone: m.phone, templateName: tpl.name, language: tpl.language, params: tpl.params.map((p) => m.vars[p]) });
    await query(
      `INSERT INTO message_log (gym_id, member_id, enquiry_id, kind, channel, phone, body, status, error, sent_by)
       VALUES ($1, $2, $3, $4, 'api', $5, $6, $7, $8, $9)`,
      [gym.id, m.member_id, m.enquiry_id, kind, m.phone, m.body, r.ok ? 'sent' : 'failed', r.ok ? null : r.error, req.user.id],
    );
    results.push({ member_id: m.member_id, enquiry_id: m.enquiry_id, name: m.name, ok: r.ok, error: r.error || null });
  }
  res.json({ sent: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results });
});

router.get('/log', async (req, res) => {
  const { limit, offset } = v.page(req.query);
  const { rows } = await query(
    `SELECT l.*, m.name AS member_name, e.name AS enquiry_name
       FROM message_log l
       LEFT JOIN members m ON m.id = l.member_id
       LEFT JOIN enquiries e ON e.id = l.enquiry_id
      WHERE l.gym_id = $1 ORDER BY l.created_at DESC LIMIT $2 OFFSET $3`,
    [req.user.gymId, limit, offset],
  );
  res.json({ items: rows });
});

export default router;
