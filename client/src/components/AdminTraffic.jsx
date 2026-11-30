import { BarChart, Button, Card, CardHeader, EmptyState, ErrorBlock, FilterPills, KpiCard, LoadingBlock } from './ui.jsx';
import { fmtDate, num } from '../lib/format.js';

const RANGES = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
  { value: 'all', label: 'All time' },
];

const PAGE_NAMES = {
  home: 'Home page',
  login: 'Gym sign-in',
  demo: 'Demo sign-in',
  checkin: 'Public QR check-in',
  payment: 'Public payment pages',
};

function TrafficSummary({ data }) {
  const dates = data.start && data.start !== data.end
    ? `${fmtDate(data.start)} – ${fmtDate(data.end, { year: true })}`
    : fmtDate(data.end, { year: true });

  return <>
    <p className="text-sm text-muted">{dates} · IST</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <KpiCard label="Unique visitors" value={num(data.visitors)} icon="users" note="One count per browser in this period." />
      <KpiCard label="Visits" value={num(data.visits)} icon="chart" note="A new visit starts after 30 minutes without a page view." />
      <KpiCard label="Page views" value={num(data.page_views)} icon="eye" note="Public pages opened, including repeats." />
    </div>
    {data.page_views === 0 ? (
      <Card><EmptyState icon="chart" title="No visits recorded in this period" text="New visits appear here after someone opens a tracked public page." /></Card>
    ) : (
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        {data.daily.length > 0 ? (
          <Card className="min-w-0">
            <CardHeader title="Page views by day" />
            <div className="px-4 py-4 sm:px-5">
              <BarChart data={data.daily.map(({ date, page_views }) => ({ label: fmtDate(date), value: page_views }))}
                ariaLabel="Public website page views by day" format={num} height={144} />
              <div className="mt-2 flex justify-between text-xs text-muted">
                <span>{fmtDate(data.start)}</span><span>{fmtDate(data.end)}</span>
              </div>
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer py-2 font-semibold">Daily counts</summary>
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-gray-200 text-left text-xs text-muted">
                    <th scope="col" className="py-2">Date</th><th scope="col" className="py-2 text-right">Page views</th>
                  </tr></thead>
                  <tbody>{data.daily.map(({ date, page_views }) => (
                    <tr key={date} className="border-b border-gray-100">
                      <td className="py-2">{fmtDate(date)}</td><td className="py-2 text-right tabular-nums">{num(page_views)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </details>
            </div>
          </Card>
        ) : null}
        <Card className={data.daily.length ? '' : 'lg:col-span-2'}>
          <CardHeader title="Page activity" />
          <ul className="divide-y divide-gray-100 px-5">
            {data.pages.map(({ page, page_views }) => (
              <li key={page} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="font-semibold">{PAGE_NAMES[page]}</span>
                <span className="shrink-0 tabular-nums text-muted">{num(page_views)} views</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    )}
  </>;
}

export default function AdminTraffic({ report, range, onRange, onReload }) {
  return (
    <section aria-labelledby="website-traffic-title" className="space-y-4">
      <div className="workspace-banner flex flex-wrap items-end justify-between gap-4 rounded-3xl px-6 py-7 text-white sm:px-8 sm:py-9">
        <div>
          <h1 id="website-traffic-title" className="font-display text-5xl font-extrabold leading-none uppercase sm:text-6xl">Website traffic</h1>
          <p className="mt-3 text-sm text-slate-300 sm:text-base">Activity on the public GymSaathi website.</p>
        </div>
        <Button size="sm" variant="outlineLight" icon="refresh" onClick={onReload}>Refresh</Button>
      </div>
      <FilterPills options={RANGES} value={range} onChange={onRange} label="Traffic date range" />
      {report.error ? <ErrorBlock error={report.error} onRetry={onReload} /> : report.data
        ? <TrafficSummary data={report.data} /> : <LoadingBlock label="Loading website traffic…" />}
    </section>
  );
}
