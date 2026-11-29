import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { useApi, useDebounced } from '../lib/useApi.js';
import { useDesktopWorkspace } from '../lib/useDesktopWorkspace.js';
import { useWhatsApp } from '../lib/whatsapp.jsx';
import { endsLabel, fmtDate, fmtTime, greeting, longToday, num, plural, rupee } from '../lib/format.js';
import { Avatar, BarChart, Button, Card, CardHeader, Chip, EmptyState, ErrorBlock, FilterPills, KpiCard, LoadingBlock, PageHeader, SearchInput, StatusChip } from '../components/ui.jsx';
import { MemberFormModal, PaymentModal } from '../components/MemberModals.jsx';
import Icon from '../components/Icon.jsx';

function MembersPanel({ wa, onCollect }) {
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const search = useDebounced(q);
  const { data, loading, error, reload } = useApi('/members', { status, search, limit: 8, sort: status === 'all' ? 'recent' : 'ending' });
  const c = data?.counts;
  const navigate = useNavigate();

  const action = (m) => {
    if (m.due > 0) return { label: 'Collect', run: () => onCollect(m) };
    if (m.status === 'expiring') return { label: 'Remind', run: () => wa.send('reminder', { member_ids: [m.id] }) };
    if (m.status === 'expired') return { label: 'Win back', run: () => wa.send('winback', { member_ids: [m.id] }) };
    return { label: 'View', run: () => navigate(`/app/members/${m.id}`) };
  };

  return (
    <Card className="min-w-0 flex-[2_1_560px]">
      <CardHeader
        title="Member activity"
        action={
          <Link to={`/app/members${status !== 'all' ? `?status=${status}` : ''}`} className="text-sm font-bold text-brand-700 hover:underline">
            View members
          </Link>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-4">
        <FilterPills
          label="Filter members"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: 'All', count: c?.all },
            { value: 'expiring', label: 'Expiring', count: c?.expiring },
            { value: 'expired', label: 'Expired', count: c?.expired },
            { value: 'due', label: 'Fee pending', count: c?.due },
          ]}
        />
        <SearchInput value={q} onChange={setQ} placeholder="Search by name or phone" className="w-full sm:w-60" label="Search members" />
      </div>
      {error ? (
        <ErrorBlock error={error} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock />
      ) : !data.items.length ? (
        <EmptyState icon="users" title="No members here" text={search ? 'Try a different name or number.' : 'Members you add will show up here.'} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-xs text-muted">
                <th className="px-5 py-3 font-semibold">Member</th>
                <th className="px-2 py-3 font-semibold">Plan</th>
                <th className="px-2 py-3 font-semibold">Ends on</th>
                <th className="px-2 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((m) => {
                const a = action(m);
                return (
                  <tr key={m.id} className="border-t border-gray-100 hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.name} className="size-8" />
                        <div className="min-w-0">
                          <Link to={`/app/members/${m.id}`} className="font-bold hover:text-brand-700">{m.name}</Link>
                          <div className="text-xs text-muted">{m.phone}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-3 text-gray-700">{m.plan_name || '—'}</td>
                    <td className="px-2 py-3 text-gray-700">{fmtDate(m.plan_end)}</td>
                    <td className="px-2 py-3">{m.due > 0 ? <Chip className="bg-brand-100 text-brand-800">{rupee(m.due)} due</Chip> : <StatusChip status={m.status} />}</td>
                    <td className="px-5 py-3 text-right">
                      <Button variant="secondary" size="sm" onClick={a.run}>
                        {a.label}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function RevenuePanel({ collection }) {
  const daily = collection.daily.map(({ day, total }) => ({ label: fmtDate(day), value: total }));
  const peak = Math.max(0, ...daily.map((day) => day.value));

  return (
    <section aria-labelledby="revenue-heading" className="workspace-banner min-w-0 rounded-3xl p-5 text-white shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="revenue-heading" className="font-semibold text-slate-200">Revenue this month</h2>
          <p className="mt-1 text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">{rupee(collection.month)}</p>
        </div>
        <Link to="/app/reports" className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm font-bold text-white hover:bg-white/10">
          <Icon name="bars" className="size-4 text-signal" /> Reports
        </Link>
      </div>
      {peak > 0 ? (
        <div className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 sm:gap-x-4">
          <div aria-hidden="true" className="flex flex-col justify-between text-right text-xs font-medium text-slate-300 tabular-nums">
            <span>{rupee(peak)}</span>
            <span>{rupee(Math.round(peak / 2))}</span>
            <span>₹0</span>
          </div>
          <div className="relative min-w-0">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col justify-between">
              <span className="border-t border-white/15" />
              <span className="border-t border-white/15" />
              <span className="border-t border-white/15" />
            </div>
            <BarChart data={daily} format={rupee} height={145} ariaLabel="Daily revenue this month" dark />
          </div>
          <div className="col-start-2 mt-2 flex justify-between gap-2 text-xs text-slate-300">
            <span>{daily[0].label}</span>
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-full bg-signal" /> Today</span>
          </div>
        </div>
      ) : (
        <div className="mt-6 flex min-h-36 items-center justify-center rounded-xl border border-dashed border-white/20 px-4 text-center text-sm text-slate-200">
          No payments recorded this month.
        </div>
      )}
    </section>
  );
}

function FollowUps({ collections, enquiries, wa }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <section aria-labelledby="collections-heading" className="flex flex-1 flex-col rounded-3xl border border-[#dce7bd] bg-[#eff6db] p-5 text-ink sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="collections-heading" className="text-base font-bold">Fees to collect</h2>
            <p className="mt-2 text-[clamp(2rem,3.4vw,2.8rem)] leading-none font-extrabold tracking-tight tabular-nums">{rupee(collections.amount)}</p>
          </div>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/70"><Icon name="wallet" className="size-5" /></span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-gray-700">
          {collections.count
            ? `${plural(collections.count, 'member')} with pending fees or a plan ending within 7 days.`
            : 'No pending fees or renewals due this week.'}
        </p>
        {collections.count ? (
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-4">
            <Button icon="message" size="sm" loading={wa.busy} className="!bg-ink hover:!bg-slate-700" onClick={() => wa.send('reminder', { member_ids: collections.members.map((member) => member.id) })}>
              Send reminders
            </Button>
            <Link to="/app/members?status=due" className="text-sm font-bold underline-offset-4 hover:underline">View pending fees</Link>
            <Link to="/app/members?status=expiring" className="text-sm font-bold underline-offset-4 hover:underline">View expiring plans</Link>
          </div>
        ) : null}
      </section>

      <Link to="/app/leads" className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm shadow-slate-900/[0.035] hover:border-brand-300">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon name="target" className="size-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">{plural(enquiries.open, 'open enquiry', 'open enquiries')}</span>
          <span className="mt-0.5 block text-xs text-muted">{enquiries.due_today ? `${enquiries.due_today} to follow up today` : 'No follow-ups due today'}</span>
        </span>
        <Icon name="chevronRight" className="size-5 shrink-0 text-gray-500" />
      </Link>
    </div>
  );
}

function AttendancePanel({ checkins }) {
  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader
        title="Recent check-ins"
        action={<Link to="/app/attendance" className="text-sm font-bold text-brand-700 hover:underline">View attendance</Link>}
      />
      {checkins.recent.length ? (
        <ul className="divide-y divide-gray-100">
          {checkins.recent.map((visit) => (
            <li key={visit.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={visit.name} className="size-8" />
              <div className="min-w-0 flex-1">
                <Link to={`/app/members/${visit.member_id}`} className="block truncate text-sm font-bold hover:text-brand-700">{visit.name}</Link>
                <p className="truncate text-xs text-muted">
                  {endsLabel(visit.plan_end).startsWith('Ends in') || !visit.plan_end ? visit.plan_name || 'No plan' : endsLabel(visit.plan_end)}
                  {visit.trainer_name ? ` · ${visit.trainer_name}` : ''}
                </p>
              </div>
              <div className="shrink-0 text-right text-xs text-muted">
                <p className="font-semibold tabular-nums text-gray-700">{fmtTime(visit.checked_in_at)}</p>
                <p>{visit.source === 'qr' ? 'QR scan' : 'Front desk'}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 py-5 text-sm text-muted">No one has checked in today.</p>
      )}
    </Card>
  );
}

export default function Overview() {
  const { user } = useAuth();
  const desktop = useDesktopWorkspace();
  const { data, error, reload } = useApi('/dashboard');
  const wa = useWhatsApp();
  const navigate = useNavigate();
  const [addOpen, setAddOpen] = useState(false);
  const [payFor, setPayFor] = useState(undefined); // undefined = closed, null = pick member

  const { collection, members, checkins, renewal, toCollect, enquiries, dropouts, windows } = data || {};
  const firstName = user.name.trim().split(/\s+/)[0];

  return (
    <div className="overview flex flex-col gap-5 sm:gap-6">
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle={longToday()}
        actions={
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" icon="checkSquare" onClick={() => navigate('/app/attendance')}>Mark attendance</Button>
            <Button variant="secondary" icon="rupee" onClick={() => setPayFor(null)}>Record payment</Button>
            <Button icon="plus" onClick={() => setAddOpen(true)}>New member</Button>
          </div>
        }
      />

      {error ? <ErrorBlock error={error} onRetry={reload} /> : !data ? <LoadingBlock label="Loading overview…" /> : <>
      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard icon="users" label="Active members" value={num(members.active)} note={`+${members.new_this_month} this month`} noteTone="good" />
        <KpiCard icon="wallet" label="Today's collection" value={rupee(collection.today)} note={`UPI ${rupee(collection.byMethod.upi)} · Cash ${rupee(collection.byMethod.cash)}`} />
        <KpiCard icon="checkSquare" label="Today's check-ins" value={num(checkins.today)} note="QR and front desk" />
        <KpiCard
          icon="chart"
          label="Renewal rate"
          value={renewal.rate === null ? '—' : `${renewal.rate}%`}
          note={renewal.ended ? `${renewal.renewed} of ${renewal.ended} renewed in 30 days` : 'No plans ended in 30 days'}
          noteTone={renewal.rate === null ? 'muted' : renewal.rate >= 70 ? 'good' : 'warn'}
        />
      </section>

      <div className="overview-main grid gap-4">
        <RevenuePanel collection={collection} />
        <FollowUps collections={toCollect} enquiries={enquiries} wa={wa} />
      </div>

      <div className="overview-detail grid items-start gap-4">
        {desktop ? <MembersPanel wa={wa} onCollect={(member) => setPayFor(member)} /> : null}

        <div className="flex min-w-0 flex-col gap-4">
          <AttendancePanel checkins={checkins} />
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <div className="flex items-center gap-2">
              <Icon name="clock" className="size-5 shrink-0 text-amber-800" />
              <h2 className="font-extrabold text-amber-950">Members to check on</h2>
            </div>
            <p className="mt-2 text-sm text-amber-950">
              {dropouts.length
                ? `${plural(dropouts.length, 'active member')} away for over ${windows.dropoutDays} days.`
                : `No active members have been away for more than ${windows.dropoutDays} days.`}
            </p>
            {dropouts.length ? (
              <>
                <ul className="mt-3 divide-y divide-amber-900/10 text-sm">
                  {dropouts.slice(0, 4).map((member) => (
                    <li key={member.id} className="flex justify-between gap-2 py-2">
                      <Link to={`/app/members/${member.id}`} className="min-w-0 truncate font-bold text-amber-950 hover:underline">{member.name}</Link>
                      <span className="shrink-0 text-amber-900">{member.days_away ? `${member.days_away} days away` : 'No visits yet'}</span>
                    </li>
                  ))}
                </ul>
                <Button variant="secondary" className="mt-3" icon="message" loading={wa.busy} onClick={() => wa.send('dropout', { member_ids: dropouts.map((member) => member.id) })}>
                  Send “We miss you”
                </Button>
              </>
            ) : null}
          </section>
        </div>
      </div>
      </>}

      <MemberFormModal open={addOpen} onClose={() => setAddOpen(false)} onSaved={(result) => navigate(`/app/members/${result.id}`)} />
      <PaymentModal
        open={payFor !== undefined}
        member={payFor || undefined}
        onClose={() => setPayFor(undefined)}
        onSaved={(payment) => {
          reload();
          wa.send('receipt', { payment_id: payment.id });
        }}
      />
      {wa.element}
    </div>
  );
}
