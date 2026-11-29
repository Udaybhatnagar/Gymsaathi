import { config } from '../config.js';
import { humanDate } from './dates.js';

// Message kinds the app can send. Utility kinds are cheap on the WhatsApp API; marketing kinds cost more.
export const MESSAGE_KINDS = {
  reminder: { label: 'Renewal reminder', category: 'utility' },
  due: { label: 'Fee pending', category: 'utility' },
  receipt: { label: 'Payment receipt', category: 'utility' },
  welcome: { label: 'Welcome', category: 'utility' },
  dropout: { label: 'We miss you', category: 'marketing' },
  winback: { label: 'Win back expired member', category: 'marketing' },
  followup: { label: 'Enquiry follow-up', category: 'marketing' },
  custom: { label: 'Custom message', category: 'marketing' },
};

// Default texts for the free click-to-WhatsApp mode. Owners can edit these in Settings.
export const DEFAULT_TEMPLATES = {
  reminder:
    'Hi {name}, your {plan} plan at {gym} ends on {end_date}. Renew now to keep your progress going 💪\nAmount: ₹{amount}\nPay by UPI: {pay_link}',
  due: 'Hi {name}, a payment of ₹{amount} is pending at {gym}. You can pay by UPI here: {pay_link}\nThank you!',
  receipt:
    'Hi {name}, we received ₹{amount} by {method} on {date}. Receipt no. {receipt_no}.\nThank you for training with {gym}!',
  welcome: 'Welcome to {gym}, {name}! 🎉 Your {plan} plan is active till {end_date}. See you at the gym!',
  dropout:
    'Hi {name}, we missed you at {gym} this week! Your plan is active till {end_date} — come in today and keep going 💪',
  winback:
    'Hi {name}, we would love to have you back at {gym}. Renew this week and restart your fitness journey. Reply to this message to know the current offer.',
  followup:
    'Hi {name}, thanks for your interest in {gym}! Come for a free trial session any day this week. Call us on {gym_phone} for timings.',
  custom: '',
};

// Default parameter order for Meta-approved templates (automatic mode). Must match the template you create in Meta.
export const DEFAULT_WA_TEMPLATES = {
  reminder: { name: '', language: 'en', params: ['name', 'plan', 'end_date', 'amount', 'pay_link'] },
  due: { name: '', language: 'en', params: ['name', 'amount', 'pay_link'] },
  receipt: { name: '', language: 'en', params: ['name', 'amount', 'date', 'receipt_no'] },
  welcome: { name: '', language: 'en', params: ['name', 'plan', 'end_date'] },
  dropout: { name: '', language: 'en', params: ['name', 'end_date'] },
  winback: { name: '', language: 'en', params: ['name'] },
  followup: { name: '', language: 'en', params: ['name', 'gym_phone'] },
};

export const VARIABLES = ['name', 'gym', 'gym_phone', 'plan', 'start_date', 'end_date', 'days_left', 'amount', 'pay_link', 'upi_id', 'receipt_no', 'method', 'date'];

export function templatesFor(gym) {
  return { ...DEFAULT_TEMPLATES, ...(gym.templates || {}) };
}

export function waTemplatesFor(gym) {
  const saved = gym.wa_templates || {};
  const out = {};
  for (const [kind, def] of Object.entries(DEFAULT_WA_TEMPLATES)) out[kind] = { ...def, ...(saved[kind] || {}) };
  return out;
}

export function render(text, vars) {
  return String(text || '').replace(/\{(\w+)\}/g, (match, key) => (vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : match));
}

/** Public payment page link that opens any UPI app with the amount filled in. */
export function payLink(gym, amount, forName) {
  const params = new URLSearchParams();
  if (amount) params.set('amount', String(amount));
  if (forName) params.set('for', forName);
  const qs = params.toString();
  return `${config.appUrl}/pay/${gym.slug}${qs ? `?${qs}` : ''}`;
}

export function waLink(phone, text) {
  return `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
}

const METHOD_LABELS = { cash: 'cash', upi: 'UPI', card: 'card', bank: 'bank transfer' };
const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** Variables for a member message. `member` is a member_summary row with renewal_price. */
export function memberVars(gym, member, { today, payment } = {}) {
  const renewal = member.renewal_price ?? member.plan_price ?? 0;
  const amount = payment ? payment.amount : member.due > 0 ? member.due : renewal;
  const daysLeft = member.plan_end && today ? Math.max(0, Math.round((Date.parse(member.plan_end) - Date.parse(today)) / 86400000)) : '';
  return {
    name: member.name?.split(' ')[0] || member.name,
    full_name: member.name,
    gym: gym.name,
    gym_phone: gym.phone || '',
    plan: member.plan_name || 'membership',
    start_date: humanDate(member.plan_start),
    end_date: humanDate(member.plan_end),
    days_left: daysLeft,
    amount: inr.format(amount || 0),
    pay_link: payLink(gym, amount, member.name),
    upi_id: gym.upi_id || '',
    receipt_no: payment?.receipt_no || '',
    method: payment ? METHOD_LABELS[payment.method] || payment.method : '',
    date: payment ? humanDate(payment.paid_on) : '',
  };
}

export function enquiryVars(gym, enquiry) {
  return {
    name: enquiry.name?.split(' ')[0] || enquiry.name,
    full_name: enquiry.name,
    gym: gym.name,
    gym_phone: gym.phone || '',
    plan: enquiry.interested_in || 'membership',
    upi_id: gym.upi_id || '',
    pay_link: payLink(gym),
  };
}
