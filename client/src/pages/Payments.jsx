import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useApi, useDebounced } from '../lib/useApi.js';
import { useDesktopWorkspace } from '../lib/useDesktopWorkspace.js';
import { useWhatsApp } from '../lib/whatsapp.jsx';
import { METHODS, addDays, fmtDate, methodLabel, rupee, todayISO } from '../lib/format.js';
import { Button, Card, ConfirmDialog, EmptyState, ErrorBlock, FilterPills, IconButton, Input, KpiCard, LoadingBlock, PageHeader, Pagination, SearchInput, Select, useToast } from '../components/ui.jsx';
import { PaymentModal } from '../components/MemberModals.jsx';
import Icon from '../components/Icon.jsx';

function rangeFor(preset) {
  const t = todayISO();
  const monthStart = `${t.slice(0, 8)}01`;
  switch (preset) {
    case 'today':
      return { from: t, to: t };
    case 'week':
      return { from: addDays(t, -6), to: t };
    case 'last_month': {
      const end = addDays(monthStart, -1);
      return { from: `${end.slice(0, 8)}01`, to: end };
    }
    default:
      return { from: monthStart, to: t };
  }
}

export default function Payments() {
  const { isOwner, can } = useAuth();
  const desktop = useDesktopWorkspace();
  const toast = useToast();
  const wa = useWhatsApp();
  const [preset, setPreset] = useState('month');
  const [range, setRange] = useState(rangeFor('month'));
  const [method, setMethod] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [payOpen, setPayOpen] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const search = useDebounced(q);

  const { data, loading, error, reload } = useApi('/payments', { ...range, method, search, page, limit: 25 });
  useEffect(() => setPage(1), [range, method, search]);

  const choosePreset = (p) => {
    setPreset(p);
    if (p !== 'custom') setRange(rangeFor(p));
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await api.del(`/payments/${toDelete.id}`);
      toast('Payment deleted');
      setToDelete(null);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const s = data?.summary;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Payments"
        subtitle="Every fee collected, with automatic receipt numbers"
        actions={can('record_payments') ? (
          <Button icon="rupee" onClick={() => setPayOpen(true)}>
            Record payment
          </Button>
        ) : null}
      />

      <div className="flex flex-wrap items-end gap-3">
        <FilterPills
          label="Date range"
          value={preset}
          onChange={choosePreset}
          options={[
            { value: 'today', label: 'Today' },
            { value: 'week', label: 'Last 7 days' },
            { value: 'month', label: 'This month' },
            { value: 'last_month', label: 'Last month' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
        {preset === 'custom' ? (
          <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
            <Input type="date" aria-label="From" value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })} className="min-w-0 sm:w-40" />
            <Input type="date" aria-label="To" value={range.to} min={range.from} max={todayISO()} onChange={(e) => setRange({ ...range, to: e.target.value })} className="min-w-0 sm:w-40" />
          </div>
        ) : null}
      </div>

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] sm:gap-3.5">
        <KpiCard label="Total collected" value={rupee(s?.total)} note={s ? `${s.count} payments · ${fmtDate(data.from)} – ${fmtDate(data.to)}` : ''} />
        <KpiCard label="UPI" value={rupee(s?.byMethod.upi)} />
        <KpiCard label="Cash" value={rupee(s?.byMethod.cash)} />
        <KpiCard label="Card + bank" value={rupee((s?.byMethod.card || 0) + (s?.byMethod.bank || 0))} />
      </section>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <h2 className="font-extrabold">Payment history</h2>
          <div className="flex w-full gap-2 sm:w-auto">
            <SearchInput value={q} onChange={setQ} placeholder={desktop ? 'Member or receipt no.' : 'Search'} className="min-w-0 flex-1 sm:w-60" label="Search payments" />
            <Select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value)} className="w-33 shrink-0 sm:w-36">
              <option value="">All methods</option>
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {error ? (
          <ErrorBlock error={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock />
        ) : !data.items.length ? (
          <EmptyState icon="rupee" title="No payments in this period" text="Payments you record will show up here." />
        ) : !desktop ? (
          <ul className="divide-y divide-gray-100">
            {data.items.map((p) => (
              <li key={p.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={`/app/members/${p.member_id}`} className="wrap-anywhere text-sm font-extrabold">{p.member_name}</Link>
                    <p className="mt-1 text-xs text-muted">{fmtDate(p.paid_on)} · {methodLabel(p.method)} · {p.receipt_no}</p>
                    {p.plan_name ? <p className="mt-1 text-xs wrap-anywhere text-muted">{p.plan_name}</p> : null}
                    {p.note ? <p className="mt-1 text-xs wrap-anywhere text-muted">{p.note}</p> : null}
                  </div>
                  <span className="shrink-0 text-sm font-extrabold tabular-nums">{rupee(p.amount)}</span>
                </div>
                <div className="mt-2 flex items-center justify-end gap-1">
                  <Link to={`/app/payments/${p.id}/receipt`} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-bold text-brand-700"><Icon name="printer" className="size-4" /> Receipt</Link>
                  <IconButton icon="message" label={`Send receipt ${p.receipt_no} on WhatsApp`} className="size-11" onClick={() => wa.send('receipt', { payment_id: p.id })} />
                  {isOwner ? <IconButton icon="trash" label={`Delete payment ${p.receipt_no}`} className="size-11 text-red-700" onClick={() => setToDelete(p)} /> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="bg-gray-50 text-left text-xs text-muted">
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-2 py-3 font-semibold">Receipt</th>
                  <th className="px-2 py-3 font-semibold">Member</th>
                  <th className="px-2 py-3 font-semibold">Plan</th>
                  <th className="px-2 py-3 font-semibold">Method</th>
                  <th className="px-2 py-3 text-right font-semibold">Amount</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {data.items.map((p) => (
                  <tr key={p.id} className="border-t border-gray-100">
                    <td className="px-5 py-3 whitespace-nowrap">{fmtDate(p.paid_on)}</td>
                    <td className="px-2 py-3 font-mono text-xs">{p.receipt_no}</td>
                    <td className="px-2 py-3">
                      <Link to={`/app/members/${p.member_id}`} className="font-semibold hover:text-brand-700">
                        {p.member_name}
                      </Link>
                      {p.note ? <div className="text-xs text-gray-500">{p.note}</div> : null}
                    </td>
                    <td className="px-2 py-3 text-gray-700">{p.plan_name || '—'}</td>
                    <td className="px-2 py-3">{methodLabel(p.method)}</td>
                    <td className="px-2 py-3 text-right font-bold">{rupee(p.amount)}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <IconButton icon="message" label="Send receipt on WhatsApp" onClick={() => wa.send('receipt', { payment_id: p.id })} />
                        <Link to={`/app/payments/${p.id}/receipt`} aria-label="Open receipt" title="Open receipt" className="inline-flex size-10 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100">
                          <Icon name="printer" className="size-5" />
                        </Link>
                        {isOwner ? <IconButton icon="trash" label="Delete payment" className="hover:text-red-700" onClick={() => setToDelete(p)} /> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data ? <Pagination page={page} limit={data.limit} total={data.total} onChange={setPage} /> : null}
      </Card>

      <PaymentModal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        onSaved={(p) => {
          reload();
          wa.send('receipt', { payment_id: p.id });
        }}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this payment?"
        text={toDelete ? `${rupee(toDelete.amount)} from ${toDelete.member_name} (${toDelete.receipt_no}) will be removed and shown as pending again.` : ''}
        loading={deleting}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      />
      {wa.element}
    </div>
  );
}
