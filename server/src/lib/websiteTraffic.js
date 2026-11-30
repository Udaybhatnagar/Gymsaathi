import { query } from '../db.js';
import { addDays, today } from './dates.js';
import { badRequest } from './errors.js';
import { oneOf } from './validate.js';

const PAGES = ['home', 'login', 'demo', 'checkin', 'payment'];
const DAYS = { today: 1, week: 7, month: 30, all: null };
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function browserId(value) {
  if (typeof value !== 'string' || value.length !== 36 || !UUID_V4.test(value)) {
    throw badRequest('Invalid website traffic identifier.');
  }
  return value;
}

export async function recordPageView({ page, visitor_id, visit_id } = {}) {
  await query(
    `INSERT INTO website_traffic (view_date, visitor_id, visit_id, page)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (view_date, visitor_id, visit_id, page)
     DO UPDATE SET page_views = website_traffic.page_views + 1`,
    [today(), browserId(visitor_id), browserId(visit_id), oneOf(page, 'Page', PAGES, { required: true })],
  );
}

export async function trafficReport(value) {
  const range = oneOf(value, 'Date range', Object.keys(DAYS)) ?? 'week';
  const days = DAYS[range];
  const end = today();
  const start = days === null ? null : addDays(end, 1 - days);
  const groups = days > 1 ? '(), (page), (view_date)' : '(), (page)';

  const { rows } = await query(
    `SELECT ${days > 1 ? 'view_date' : 'NULL::date AS view_date'}, page,
            MIN(view_date) AS first_view,
            COUNT(DISTINCT visitor_id) AS visitors,
            COUNT(DISTINCT (visitor_id, visit_id)) AS visits,
            COALESCE(SUM(page_views), 0) AS page_views
       FROM website_traffic
      WHERE view_date BETWEEN COALESCE($1::date, '-infinity'::date) AND $2::date
      GROUP BY GROUPING SETS (${groups})`,
    [start, end],
  );

  const { first_view, visitors, visits, page_views } = rows.find((row) => row.page === null && row.view_date === null);
  const pages = rows.filter((row) => row.page !== null)
    .map(({ page, page_views }) => ({ page, page_views }))
    .sort((a, b) => b.page_views - a.page_views || a.page.localeCompare(b.page));
  const viewsByDate = new Map(rows.filter((row) => row.view_date !== null)
    .map((row) => [row.view_date, row.page_views]));
  const daily = days > 1 ? Array.from({ length: days }, (_, i) => {
    const date = addDays(start, i);
    return { date, page_views: viewsByDate.get(date) ?? 0 };
  }) : [];

  return { start: start ?? first_view, end, visitors, visits, page_views, pages, daily };
}
