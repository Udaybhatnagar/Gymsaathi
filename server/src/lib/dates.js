// All business dates use Indian Standard Time and the 'YYYY-MM-DD' format.
export const TZ = 'Asia/Kolkata';

const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Today's date in IST, e.g. '2026-11-28'. */
export function today(now = new Date()) {
  return ymd.format(now);
}

function toUTC(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(dateStr, n) {
  const dt = toUTC(dateStr);
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a, b) {
  return Math.round((toUTC(b) - toUTC(a)) / 86400000);
}

/** First and last day of a 'YYYY-MM' month. */
export function monthRange(ym) {
  const [y, m] = ym.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { start, end };
}

export function currentMonth(now = new Date()) {
  return today(now).slice(0, 7);
}

const human = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** '2026-11-28' -> '28 Nov 2026' */
export function humanDate(dateStr) {
  if (!dateStr) return '';
  return human.format(toUTC(dateStr));
}
