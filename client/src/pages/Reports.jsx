import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../lib/useApi.js';
import { useWhatsApp } from '../lib/whatsapp.jsx';
import { fmtDate, methodLabel, num, rupee, sourceLabel, todayISO } from '../lib/format.js';
import { BarChart, Button, Card, CardHeader, EmptyState, ErrorBlock, Input, KpiCard, LoadingBlock, PageHeader } from '../components/ui.jsx';

const monthName = (ym) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortMonth = (ym) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });

export default function Reports() {
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const { data, loading, error, reload } = useApi('/reports', { month });
  const wa = useWhatsApp();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reports"
        subtitle={monthName(month)}
        actions={<Input type="month" aria-label="Month" value={month} max={todayISO().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} className="w-48" />}
      />

      {error ? (
        <ErrorBlock error={error} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock />
      ) : (
        <>
          <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3.5">
            <KpiCard label="Collection" value={rupee(data.collection.total)} note={`${data.collection.count} payments`} />
            <KpiCard label="New members" value={num(data.members.joined)} />
            <KpiCard label="Renewals" value={num(data.members.renewals)} note={data.members.lapsed.length ? `${data.members.lapsed.length} did not renew` : 'Nobody lapsed'} noteTone={data.members.lapsed.length ? 'warn' : 'good'} />
            <KpiCard label="Check-ins per day" value={data.attendance.avg_per_day} note={`${num(data.attendance.unique_members)} members came`} />
          </section>

          <Card>
            <CardHeader title="Daily collection" subtitle="Hover a bar to see the amount" />
            <div className="px-5 pt-6 pb-4">
              <BarChart data={data.collection.daily.map((d) => ({ label: fmtDate(d.day), value: d.collection }))} format={rupee} highlightLast={false} height={170} ariaLabel="Daily collection" />
              <div className="mt-2 flex justify-between text-[11px] text-gray-500">
                <span>{fmtDate(data.range.start)}</span>
                <span>{fmtDate(data.range.end)}</span>
              </div>
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Last 6 months" />
              <div className="px-5 pt-6 pb-4">
                <BarChart data={data.collection.months.map((m) => ({ label: monthName(m.month), value: m.total }))} format={rupee} height={150} ariaLabel="Collection for the last 6 months" />
                <div className="mt-2 grid grid-cols-6 text-center text-[11px] text-gray-500">
                  {data.collection.months.map((m) => (
                    <span key={m.month}>{shortMonth(m.month)}</span>
                  ))}
                </div>
              </div>
            </Card>
            <Card>
              <CardHeader title="How members paid" />
              <ul className="flex flex-col gap-4 px-5 py-5">
                {Object.entries(data.collection.byMethod).map(([k, v]) => {
                  const pct = data.collection.total ? Math.round((v / data.collection.total) * 100) : 0;
                  return (
                    <li key={k}>
                      <div className="flex justify-between text-sm">
                        <span className="font-semibold">{methodLabel(k)}</span>
                        <span className="text-gray-700">
                          {rupee(v)} · {pct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2.5 rounded-full bg-gray-100">
                        <div className="h-2.5 rounded-full bg-brand-600" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Plans sold" subtitle="Plans that started this month" />
              {data.members.plansSold.length ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th className="px-5 py-2.5 font-semibold">Plan</th>
                      <th className="px-2 py-2.5 text-right font-semibold">Sold</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.members.plansSold.map((p) => (
                      <tr key={p.plan_name} className="border-t border-gray-100">
                        <td className="px-5 py-3 font-semibold">{p.plan_name}</td>
                        <td className="px-2 py-3 text-right">{p.count}</td>
                        <td className="px-5 py-3 text-right">{rupee(p.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <EmptyState icon="calendar" title="No plans started this month" />
              )}
            </Card>

            <Card>
              <CardHeader
                title="Did not renew"
                subtitle="Plan ended this month and not renewed yet"
                action={
                  data.members.lapsed.length ? (
                    <Button size="sm" variant="whatsapp" icon="message" onClick={() => wa.send('winback', { member_ids: data.members.lapsed.map((m) => m.id) })}>
                      Invite all back
                    </Button>
                  ) : null
                }
              />
              {data.members.lapsed.length ? (
                <ul className="max-h-80 divide-y divide-gray-100 overflow-y-auto">
                  {data.members.lapsed.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <Link to={`/app/members/${m.id}`} className="font-semibold hover:text-brand-700">
                        {m.name}
                      </Link>
                      <span className="text-gray-600">
                        {m.plan_name} · ended {fmtDate(m.plan_end)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState icon="heart" title="Everyone renewed" />
              )}
            </Card>
          </div>

          <Card>
            <CardHeader title="Enquiries" subtitle={`${data.enquiries.created} new enquiries · ${data.enquiries.joined} joined · ${data.enquiries.lost} lost`} />
            {data.enquiries.bySource.length ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="px-5 py-2.5 font-semibold">Source</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Enquiries</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Joined</th>
                    <th className="px-5 py-2.5 text-right font-semibold">Conversion</th>
                  </tr>
                </thead>
                <tbody>
                  {data.enquiries.bySource.map((s) => (
                    <tr key={s.source} className="border-t border-gray-100">
                      <td className="px-5 py-3 font-semibold">{sourceLabel(s.source)}</td>
                      <td className="px-2 py-3 text-right">{s.count}</td>
                      <td className="px-2 py-3 text-right">{s.joined}</td>
                      <td className="px-5 py-3 text-right">{s.count ? Math.round((s.joined / s.count) * 100) : 0}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState icon="target" title="No enquiries this month" />
            )}
          </Card>
        </>
      )}
      {wa.element}
    </div>
  );
}
