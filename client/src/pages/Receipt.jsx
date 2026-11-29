import { Link, useParams } from 'react-router-dom';
import { useApi } from '../lib/useApi.js';
import { useWhatsApp } from '../lib/whatsapp.jsx';
import { fmtDate, methodLabel, rupee } from '../lib/format.js';
import { Button, ErrorBlock, LoadingBlock } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

export default function Receipt() {
  const { id } = useParams();
  const { data, loading, error, reload } = useApi(`/payments/${id}`);
  const wa = useWhatsApp();

  if (error) return <ErrorBlock error={error} onRetry={reload} />;
  if (loading && !data) return <LoadingBlock />;
  const { payment: p, gym, balance_due: balance } = data;

  const rows = [
    ['Member', `${p.member_name} (${p.member_phone})`],
    p.plan_name ? ['Plan', `${p.plan_name}${p.start_date ? ` · ${fmtDate(p.start_date, { year: true })} to ${fmtDate(p.end_date, { year: true })}` : ''}`] : null,
    p.plan_price ? ['Plan price', `${rupee(p.plan_price)}${p.discount ? ` − ${rupee(p.discount)} discount = ${rupee(p.plan_amount)}` : ''}`] : null,
    ['Paid by', methodLabel(p.method)],
    p.note ? ['Note', p.note] : null,
    p.received_by_name ? ['Received by', p.received_by_name] : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link to={`/app/members/${p.member_id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-gray-900">
          <Icon name="chevronLeft" className="size-4" /> {p.member_name}
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="whatsapp" icon="message" onClick={() => wa.send('receipt', { payment_id: p.id })}>
            Send on WhatsApp
          </Button>
          <Button variant="secondary" icon="printer" onClick={() => window.print()}>
            Print
          </Button>
        </div>
      </div>

      <article className="mx-auto w-full max-w-2xl rounded-2xl border border-gray-200 bg-white p-4 sm:p-8 print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <h1 className="text-xl font-extrabold">{gym.name}</h1>
            <p className="mt-1 text-sm text-muted">{[gym.address, gym.city].filter(Boolean).join(', ')}</p>
            {gym.phone ? <p className="text-sm text-muted">Phone: {gym.phone}</p> : null}
            {gym.gstin ? <p className="text-sm text-muted">GSTIN: {gym.gstin}</p> : null}
          </div>
          <div className="text-right">
            <div className="text-xs font-bold tracking-wider text-brand-700 uppercase">Payment receipt</div>
            <div className="mt-1 font-mono text-lg font-bold">{p.receipt_no}</div>
            <div className="text-sm text-muted">{fmtDate(p.paid_on, { year: true })}</div>
          </div>
        </header>

        <dl className="divide-y divide-gray-100">
          {rows.map(([k, v]) => (
            <div key={k} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
              <dt className="text-muted">{k}</dt>
              <dd className="wrap-anywhere text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 flex items-center justify-between rounded-xl bg-brand-50 px-5 py-4">
          <span className="font-semibold text-brand-900">Amount received</span>
          <span className="text-2xl font-extrabold text-brand-900">{rupee(p.amount)}</span>
        </div>
        <p className="mt-3 text-right text-sm text-muted">{balance > 0 ? `Balance pending: ${rupee(balance)}` : 'No balance pending'}</p>
        <p className="mt-8 text-center text-xs text-gray-500">Thank you for training with us. This is a computer-generated receipt.</p>
      </article>
      {wa.element}
    </div>
  );
}
