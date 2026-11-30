import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useApi } from '../lib/useApi.js';
import { useDesktopWorkspace } from '../lib/useDesktopWorkspace.js';
import { useWhatsApp } from '../lib/whatsapp.jsx';
import { addDays, endsLabel, fmtDate, fmtDateTime, fmtTime, methodLabel, rupee, todayISO } from '../lib/format.js';
import { Avatar, Button, Card, Chip, EmptyState, ErrorBlock, LoadingBlock, StatusChip, Tabs, cx, useToast } from '../components/ui.jsx';
import { DeleteMemberDialog, MemberFormModal, PaymentModal, RenewModal } from '../components/MemberModals.jsx';
import Icon from '../components/Icon.jsx';

const KIND_LABELS = { reminder: 'Renewal reminder', due: 'Fee pending', receipt: 'Receipt', welcome: 'Welcome', dropout: 'We miss you', winback: 'Win back', followup: 'Follow-up', custom: 'Message' };

function Stat({ label, value, sub, tone }) {
  return (
    <div className="min-w-0 flex-1 basis-40 rounded-xl bg-gray-50 px-3 py-3 sm:px-4">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className={cx('mt-0.5 text-base font-extrabold wrap-anywhere sm:text-lg', tone)}>{value}</div>
      {sub ? <div className="text-xs text-muted">{sub}</div> : null}
    </div>
  );
}

function VisitGrid({ visits }) {
  const days = useMemo(() => {
    const set = new Set(visits.map((v) => v.check_in_date));
    const today = todayISO();
    return Array.from({ length: 42 }, (_, i) => {
      const d = addDays(today, i - 41);
      return { d, on: set.has(d) };
    });
  }, [visits]);
  return (
    <div>
      <div role="img" aria-label="Visits in the last 6 weeks" className="grid w-fit grid-cols-[repeat(14,minmax(0,1fr))] gap-1 sm:gap-1.5">
        {days.map((x) => (
          <span key={x.d} title={`${fmtDate(x.d)}${x.on ? ' · visited' : ''}`} className={cx('size-3.5 rounded-[4px] sm:size-5 sm:rounded-[5px]', x.on ? 'bg-brand-600' : 'bg-gray-100')} />
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">Last 6 weeks · each square is a day</p>
    </div>
  );
}

export default function MemberProfile() {
  const { id } = useParams();
  const { gym, isOwner, can } = useAuth();
  const desktop = useDesktopWorkspace();
  const toast = useToast();
  const navigate = useNavigate();
  const wa = useWhatsApp();
  const { data, loading, error, reload } = useApi(`/members/${id}`);
  const [tab, setTab] = useState('plans');
  const [modal, setModal] = useState(null); // 'edit' | 'renew' | 'pay' | 'delete'
  const [busy, setBusy] = useState(false);

  if (error) return <ErrorBlock error={error} onRetry={reload} />;
  if (loading && !data) return <LoadingBlock />;

  const { member: m, memberships, payments, visits, visitStats, messages, nextStart } = data;
  const checkedInToday = visits[0]?.check_in_date === todayISO();

  const checkIn = async () => {
    setBusy(true);
    try {
      const r = await api.post('/attendance', { member_id: m.id });
      toast(r.already ? `${m.name} already checked in today` : `${m.name} checked in`);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const messageKind = m.due > 0 ? 'due' : m.status === 'expired' ? 'winback' : 'reminder';

  return (
    <div className="flex flex-col gap-5">
      <Link to="/app/members" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-gray-600 hover:text-gray-900">
        <Icon name="chevronLeft" className="size-4" /> Members
      </Link>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar name={m.name} className="size-14 text-lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold tracking-tight">{m.name}</h1>
                <StatusChip status={m.status} />
                {m.due > 0 ? <Chip className="bg-brand-100 text-brand-800">{rupee(m.due)} due</Chip> : null}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                {gym?.is_demo ? <span>{m.phone}</span> : (
                  <a href={`tel:+91${m.phone}`} className="inline-flex items-center gap-1.5 hover:text-gray-900">
                    <Icon name="phone" className="size-4" /> {m.phone}
                  </a>
                )}
                <span>Member since {fmtDate(m.joined_on, { year: true })}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="whatsapp" icon="message" loading={wa.busy} onClick={() => wa.send(messageKind, { member_ids: [m.id] })}>
              {messageKind === 'due' ? 'Ask for fee' : messageKind === 'winback' ? 'Invite back' : 'Send reminder'}
            </Button>
            {can('manage_members') ? <Button icon="refresh" onClick={() => setModal('renew')}>
              Renew plan
            </Button> : null}
            {can('record_payments') ? <Button variant="secondary" icon="rupee" onClick={() => setModal('pay')}>
              Record payment
            </Button> : null}
            {can('manage_attendance') ? <Button variant="secondary" icon="check" loading={busy} disabled={checkedInToday} onClick={checkIn}>
              {checkedInToday ? 'Checked in' : 'Check in'}
            </Button> : null}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:mt-6 sm:flex sm:flex-wrap sm:gap-3">
          <Stat label="Current plan" value={m.plan_name || 'None'} sub={m.plan_start ? `${fmtDate(m.plan_start)} – ${fmtDate(m.plan_end)}` : 'Add a plan to start'} />
          <Stat label="Plan ends" value={m.plan_end ? fmtDate(m.plan_end, { year: true }) : '—'} sub={endsLabel(m.plan_end)} tone={m.status === 'expired' ? 'text-red-700' : m.status === 'expiring' ? 'text-amber-700' : ''} />
          <Stat label="Pending fee" value={rupee(Math.max(0, m.due))} sub={m.due < 0 ? `${rupee(-m.due)} paid in advance` : m.due > 0 ? 'Collect at next visit' : 'All paid'} tone={m.due > 0 ? 'text-brand-700' : ''} />
          <Stat label="Visits (30 days)" value={visitStats.last_30_days} sub={m.last_visit ? `Last: ${fmtDate(m.last_visit)}` : 'Never visited'} />
        </div>
      </Card>

      <Card>
        <div className="px-3 pt-1">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'plans', label: `Plans (${memberships.length})` },
              { value: 'payments', label: `Payments (${payments.length})` },
              { value: 'visits', label: 'Attendance' },
              { value: 'messages', label: 'Messages' },
              { value: 'details', label: 'Details' },
            ]}
          />
        </div>

        {tab === 'plans' &&
          (memberships.length && !desktop ? (
            <ul className="divide-y divide-gray-100">
              {memberships.map((ms) => (
                <li key={ms.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3 text-sm font-bold"><span className="wrap-anywhere">{ms.plan_name}</span><span>{rupee(ms.amount)}</span></div>
                  <p className="mt-1 text-xs text-muted">{fmtDate(ms.start_date, { year: true })} – {fmtDate(ms.end_date, { year: true })}</p>
                  {ms.discount ? <p className="mt-1 text-xs text-muted">{rupee(ms.price)} before {rupee(ms.discount)} discount</p> : null}
                </li>
              ))}
            </ul>
          ) : memberships.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="px-5 py-3 font-semibold">Plan</th>
                    <th className="px-2 py-3 font-semibold">From</th>
                    <th className="px-2 py-3 font-semibold">To</th>
                    <th className="px-2 py-3 font-semibold">Price</th>
                    <th className="px-5 py-3 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {memberships.map((ms) => (
                    <tr key={ms.id} className="border-t border-gray-100">
                      <td className="px-5 py-3 font-semibold">{ms.plan_name}</td>
                      <td className="px-2 py-3">{fmtDate(ms.start_date, { year: true })}</td>
                      <td className="px-2 py-3">{fmtDate(ms.end_date, { year: true })}</td>
                      <td className="px-2 py-3 text-gray-600">
                        {rupee(ms.price)}
                        {ms.discount ? ` − ${rupee(ms.discount)} off` : ''}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold">{rupee(ms.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon="calendar" title="No plan yet" text="Add a plan to start tracking this member's fees." action={can('manage_members') ? <Button onClick={() => setModal('renew')}>Add plan</Button> : null} />
          ))}

        {tab === 'payments' &&
          (payments.length && !desktop ? (
            <ul className="divide-y divide-gray-100">
              {payments.map((p) => (
                <li key={p.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3 text-sm font-bold"><span>{p.receipt_no}</span><span>{rupee(p.amount)}</span></div>
                  <p className="mt-1 text-xs text-muted">{fmtDate(p.paid_on, { year: true })} · {methodLabel(p.method)}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                    <Button variant="ghost" icon="message" onClick={() => wa.send('receipt', { payment_id: p.id })}>Send</Button>
                    <Link to={`/app/payments/${p.id}/receipt`} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-brand-700"><Icon name="printer" className="size-4" /> Receipt</Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : payments.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-2 py-3 font-semibold">Receipt</th>
                    <th className="px-2 py-3 font-semibold">Method</th>
                    <th className="px-2 py-3 text-right font-semibold">Amount</th>
                    <th className="px-5 py-3 text-right font-semibold" />
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className="border-t border-gray-100">
                      <td className="px-5 py-3">{fmtDate(p.paid_on, { year: true })}</td>
                      <td className="px-2 py-3 font-mono text-xs">{p.receipt_no}</td>
                      <td className="px-2 py-3">{methodLabel(p.method)}</td>
                      <td className="px-2 py-3 text-right font-semibold">{rupee(p.amount)}</td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="ghost" icon="message" onClick={() => wa.send('receipt', { payment_id: p.id })}>
                            Send
                          </Button>
                          <Link to={`/app/payments/${p.id}/receipt`} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold text-gray-700 hover:bg-gray-100">
                            <Icon name="printer" className="size-4" /> Receipt
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon="rupee" title="No payments yet" action={can('record_payments') ? <Button onClick={() => setModal('pay')}>Record payment</Button> : null} />
          ))}

        {tab === 'visits' && (
          <div className="flex flex-wrap gap-8 px-5 py-5">
            <VisitGrid visits={visits} />
            <div className="min-w-48 flex-1">
              <h3 className="text-sm font-extrabold">Recent check-ins</h3>
              {visits.length ? (
                <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                  {visits.slice(0, 8).map((v) => (
                    <li key={v.id} className="flex justify-between gap-3 text-gray-700">
                      <span>{fmtDate(v.check_in_date, { year: true })}</span>
                      <span className="text-gray-500">
                        {fmtTime(v.checked_in_at)} · {v.source === 'qr' ? 'QR' : 'Desk'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted">No visits recorded yet.</p>
              )}
              <p className="mt-3 text-xs text-muted">{visitStats.total} visits in total</p>
            </div>
          </div>
        )}

        {tab === 'messages' &&
          (messages.length ? (
            <ul className="divide-y divide-gray-100">
              {messages.map((msg) => (
                <li key={msg.id} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Chip className="bg-gray-100 text-gray-700">{KIND_LABELS[msg.kind] || msg.kind}</Chip>
                    <span className="text-muted">{fmtDateTime(msg.created_at)}</span>
                    <span className={cx('font-semibold', msg.status === 'failed' ? 'text-red-700' : 'text-emerald-700')}>
                      {msg.status === 'failed' ? `Failed: ${msg.error}` : msg.channel === 'api' ? 'Sent automatically' : 'Opened in WhatsApp'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm whitespace-pre-line text-gray-700">{msg.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="message" title="No messages yet" text="Reminders and receipts you send will be listed here." />
          ))}

        {tab === 'details' && (
          <div className="px-5 py-5">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ['Mobile', m.phone],
                ['Email', m.email],
                ['Gender', m.gender ? m.gender[0].toUpperCase() + m.gender.slice(1) : null],
                ['Date of birth', m.dob ? fmtDate(m.dob, { year: true }) : null],
                ['Address', m.address],
                ['Emergency contact', m.emergency_contact],
                ['Joined on', fmtDate(m.joined_on, { year: true })],
              ].map(([k, val]) => (
                <div key={k}>
                  <dt className="text-xs font-medium text-muted">{k}</dt>
                  <dd className="mt-0.5 text-sm">{val || '—'}</dd>
                </div>
              ))}
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-xs font-medium text-muted">Notes</dt>
                <dd className="mt-0.5 text-sm whitespace-pre-line">{m.notes || '—'}</dd>
              </div>
            </dl>
            <div className="mt-6 flex flex-wrap gap-2">
              {can('manage_members') ? <Button variant="secondary" icon="edit" onClick={() => setModal('edit')}>
                Edit details
              </Button> : null}
              {isOwner ? (
                <Button variant="ghost" icon="trash" className="text-red-700 hover:bg-red-50" onClick={() => setModal('delete')}>
                  Delete member
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </Card>

      <MemberFormModal open={modal === 'edit'} member={m} onClose={() => setModal(null)} onSaved={reload} />
      <RenewModal
        open={modal === 'renew'}
        member={m}
        nextStart={nextStart}
        onClose={() => setModal(null)}
        onSaved={(r) => {
          reload();
          if (r.payment) wa.send('receipt', { payment_id: r.payment.id });
        }}
      />
      <PaymentModal
        open={modal === 'pay'}
        member={m}
        onClose={() => setModal(null)}
        onSaved={(p) => {
          reload();
          wa.send('receipt', { payment_id: p.id });
        }}
      />
      {isOwner ? (
        <DeleteMemberDialog
          member={modal === 'delete' ? m : null}
          onClose={() => setModal(null)}
          onDeleted={() => navigate('/app/members', { replace: true })}
        />
      ) : null}
      {wa.element}
    </div>
  );
}
