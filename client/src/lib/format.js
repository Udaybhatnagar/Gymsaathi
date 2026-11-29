const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** 123400 -> '₹1,23,400' */
export const rupee = (n) => `₹${inr.format(Number(n) || 0)}`;
export const num = (n) => inr.format(Number(n) || 0);

const TZ = 'Asia/Kolkata';
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const shortDate = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const clockTime = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: TZ });

export const todayISO = () => ymd.format(new Date());

function parseDay(s) {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(s, n) {
  const d = parseDay(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  return Math.round((parseDay(b) - parseDay(a)) / 86400000);
}

/** '2026-11-28' -> '28 Nov 2026' (or without year when it is this year) */
export function fmtDate(s, { year } = {}) {
  if (!s) return '—';
  const d = parseDay(s);
  const showYear = year ?? d.getUTCFullYear() !== new Date().getFullYear();
  return Number.isNaN(+d) ? 'Invalid Date' : (showYear ? fullDate : shortDate).format(d);
}

export function fmtTime(ts) {
  if (!ts) return '';
  const date = new Date(ts);
  return Number.isNaN(+date) ? 'Invalid Date' : clockTime.format(date);
}

export function fmtDateTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: TZ });
}

export function longToday() {
  return new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
}

export function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: TZ }).format(new Date()));
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** 'Ends today', 'Ends in 3 days', 'Ended 5 days ago' */
export function endsLabel(planEnd) {
  if (!planEnd) return 'No plan';
  const d = daysBetween(todayISO(), planEnd);
  if (d === 0) return 'Ends today';
  if (d === 1) return 'Ends tomorrow';
  if (d > 1) return `Ends in ${d} days`;
  if (d === -1) return 'Ended yesterday';
  return `Ended ${-d} days ago`;
}

export const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

export const STATUS = {
  active: { label: 'Active', className: 'bg-emerald-100 text-emerald-800' },
  expiring: { label: 'Expiring', className: 'bg-amber-100 text-amber-800' },
  expired: { label: 'Expired', className: 'bg-red-100 text-red-800' },
  no_plan: { label: 'No plan', className: 'bg-gray-100 text-gray-700' },
  due: { label: 'Fee due', className: 'bg-brand-100 text-brand-800' },
};

export const METHODS = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank', label: 'Bank transfer' },
];
export const methodLabel = (m) => METHODS.find((x) => x.value === m)?.label || m;

export const ENQUIRY_STATUS = {
  new: { label: 'New', className: 'bg-brand-100 text-brand-800' },
  follow_up: { label: 'Follow-up', className: 'bg-amber-100 text-amber-800' },
  joined: { label: 'Joined', className: 'bg-emerald-100 text-emerald-800' },
  lost: { label: 'Lost', className: 'bg-gray-100 text-gray-700' },
};

export const SOURCES = [
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'phone', label: 'Phone call' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'google', label: 'Google' },
  { value: 'referral', label: 'Referral' },
  { value: 'other', label: 'Other' },
];
export const sourceLabel = (s) => SOURCES.find((x) => x.value === s)?.label || s;

export const ROLES = {
  owner: 'Owner',
  staff: 'Front desk',
  trainer: 'Trainer',
};

export const plural = (n, word, many = `${word}s`) => `${num(n)} ${n === 1 ? word : many}`;
