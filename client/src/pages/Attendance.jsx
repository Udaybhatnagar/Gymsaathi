import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { checkinUrl, isLoopback } from '../lib/checkinUrl.js';
import { useAuth } from '../lib/auth.jsx';
import { useApi } from '../lib/useApi.js';
import { endsLabel, fmtDate, fmtTime, longToday, todayISO } from '../lib/format.js';
import { Avatar, BarChart, Button, Card, CardHeader, EmptyState, ErrorBlock, IconButton, Input, KpiCard, LoadingBlock, Modal, PageHeader, StatusChip, useToast } from '../components/ui.jsx';
import { MemberPicker } from '../components/MemberModals.jsx';
import QrImage from '../components/QrImage.jsx';
import Icon from '../components/Icon.jsx';
import { BrandMark } from '../components/Brand.jsx';

function QrPoster({ onClose }) {
  const { gym } = useAuth();
  const toast = useToast();
  const [readyUrl, setReadyUrl] = useState(null);
  const linkRef = useRef(null);
  const posterRef = useRef(null);
  const nextUrl = checkinUrl(gym, window.location.origin);
  const url = nextUrl.href;
  const localOnly = isLoopback(nextUrl.hostname);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      toast('Check-in link copied');
    } catch {
      linkRef.current?.focus();
      linkRef.current?.select();
      toast('Link selected. Copy it from the text field.', 'info');
    }
  }

  function printPoster() {
    const sheet = posterRef.current.cloneNode(true);
    sheet.classList.add('qr-print-sheet');
    sheet.setAttribute('aria-hidden', 'true');
    document.body.append(sheet);
    document.body.classList.add('print-poster');
    const cleanup = () => {
      sheet.remove();
      document.body.classList.remove('print-poster');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    try {
      window.print();
    } catch {
      cleanup();
      toast('Couldn’t open the print dialog', 'error');
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Check-in QR poster"
      footer={
        <>
          <Button
            variant="secondary"
            icon="copy"
            onClick={copyLink}
          >
            Copy link
          </Button>
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-xl border border-gray-300 px-4 text-sm font-semibold hover:bg-gray-50">
            <Icon name="external" className="size-4" /> Open check-in page
          </a>
          <Button
            icon="printer"
            disabled={readyUrl !== url || localOnly}
            onClick={printPoster}
          >
            Print poster
          </Button>
        </>
      }
    >
      <div ref={posterRef} className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white px-4 py-5 text-center sm:px-6">
        <BrandMark className="mb-3 size-14" />
        <div className="font-bold text-brand-700">{gym.name}</div>
        <h3 className="mt-1 font-display text-5xl leading-none font-bold uppercase">Scan to check in</h3>
        <QrImage text={url} size={216} label="Check-in QR code" className="mt-2 max-w-full" onReady={() => setReadyUrl(url)} />
        <p className="max-w-xs text-sm text-gray-700">Scan with your phone camera and enter your registered mobile number.</p>
        <p className="mt-2 hidden max-w-xs text-xs break-all text-gray-500 print:block">{url}</p>
      </div>
      <label className="mt-4 block text-sm font-bold">
        Check-in link
        <input ref={linkRef} value={url} readOnly className="mt-1.5 block w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 font-mono text-base font-normal" />
      </label>
      {localOnly ? <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">This address only works on this device. Open GymSaathi from a network address your phone can reach, or set APP_URL to your public gym website before printing.</p> : null}
    </Modal>
  );
}

export default function Attendance() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useState(todayISO());
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const kiosk = params.get('kiosk') === '1';
  const { data, loading, error, reload } = useApi('/attendance', { date });
  const isToday = date === todayISO();
  const { gym, can } = useAuth();
  const canCheckIn = can('manage_attendance');

  useEffect(() => {
    if (!isToday || loading) return;
    const refreshToday = () => {
      if (document.visibilityState === 'visible') reload();
    };
    const timer = setTimeout(refreshToday, 20_000);
    document.addEventListener('visibilitychange', refreshToday);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refreshToday);
    };
  }, [isToday, loading, reload]);

  const busiest = useMemo(() => {
    if (!data) return null;
    const entries = Object.entries(data.hours);
    if (!entries.length) return null;
    const [h] = entries.sort((a, b) => b[1] - a[1])[0];
    const hour = Number(h);
    const fmt = (x) => `${((x + 11) % 12) + 1} ${x < 12 ? 'AM' : 'PM'}`;
    return `${fmt(hour)} – ${fmt((hour + 1) % 24)}`;
  }, [data]);

  const checkIn = async (member) => {
    setBusy(true);
    try {
      const r = await api.post('/attendance', { member_id: member.id });
      if (r.already) toast(`${member.name} is already checked in today`, 'info');
      else toast(r.member.status === 'expired' ? `${member.name} checked in — plan has EXPIRED` : `${member.name} checked in`, r.member.status === 'expired' ? 'error' : 'success');
      setPicked(null);
      if (isToday) reload();
      else setDate(todayISO());
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const undo = async (row) => {
    try {
      await api.del(`/attendance/${row.id}`);
      toast('Check-in removed');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const weekAvg = data ? Math.round(data.week.reduce((a, d) => a + d.count, 0) / 7) : 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Attendance"
        subtitle={isToday ? longToday() : fmtDate(date, { year: true })}
        actions={
          <>
            <Input type="date" aria-label="Choose date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} className="w-38 min-w-0 sm:w-44" />
            <Button variant="secondary" icon="qr" onClick={() => setParams({ kiosk: '1' })}>
              QR poster
            </Button>
          </>
        }
      />

      {canCheckIn ? <Card className="p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon name="checkSquare" className="size-5" /></span>
          <div>
            <h2 className="font-extrabold">Front-desk check-in</h2>
            <p className="mt-0.5 text-sm text-muted">Find a member to check them in for today.</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-[1_1_320px]">
            <MemberPicker value={picked} onChange={setPicked} />
          </div>
          <Button size="lg" icon="check" className="w-full sm:w-auto" disabled={!picked} loading={busy} onClick={() => checkIn(picked)}>
            Check in
          </Button>
        </div>
        {picked && (picked.status === 'expired' || picked.status === 'no_plan') ? (
          <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-red-700">
            <Icon name="alert" className="size-4" /> {picked.status === 'expired' ? `Plan ended on ${fmtDate(picked.plan_end, { year: true })}. Ask them to renew.` : 'This member has no plan.'}
          </p>
        ) : null}
      </Card> : null}

      {error ? (
        <ErrorBlock error={error} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock />
      ) : (
        <>
          <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3.5">
            <KpiCard icon="checkSquare" label={isToday ? 'Checked in today' : 'Checked in'} value={data.count} />
            <KpiCard icon="bars" label="Daily average (7 days)" value={weekAvg} />
            <KpiCard icon="clock" label="Busiest hour" value={busiest || '—'} />
          </section>

          <div className="flex flex-wrap items-start gap-5">
            <Card className="min-w-0 flex-[2_1_520px]">
              <CardHeader title={`Check-ins (${data.count})`} subtitle={isToday ? 'Newest first' : fmtDate(date, { year: true })} />
              {data.items.length ? (
                <ul className="divide-y divide-gray-100">
                  {data.items.map((r) => (
                    <li key={r.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-4 py-3 sm:flex sm:gap-3 sm:px-5">
                      <Avatar name={r.name} />
                      <div className="min-w-0 flex-1">
                        <Link to={`/app/members/${r.member_id}`} className="font-semibold wrap-anywhere hover:text-brand-700">
                          {r.name}
                        </Link>
                        <div className="text-xs text-gray-500">
                          {r.plan_name || 'No plan'} · {endsLabel(r.plan_end)}
                        </div>
                      </div>
                      <div className="col-start-2 row-start-2"><StatusChip status={r.status} /></div>
                      <span className="col-start-3 row-start-2 text-right text-xs text-gray-500 sm:w-20">
                        {fmtTime(r.checked_in_at)}
                        <br />
                        {r.source === 'qr' ? 'QR scan' : 'Front desk'}
                      </span>
                      {canCheckIn ? <IconButton icon="x" label={`Remove check-in for ${r.name}`} className="col-start-3 row-start-1 justify-self-end" onClick={() => undo(r)} /> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState icon="checkSquare" title="No check-ins" text={isToday ? 'Check-ins from the desk and the QR poster appear here.' : 'Nobody checked in on this day.'} />
              )}
            </Card>
            <Card className="min-w-0 flex-[1_1_300px] p-5">
              <h2 className="font-extrabold">Last 7 days</h2>
              <div className="mt-5">
                <BarChart data={data.week.map((d) => ({ label: fmtDate(d.day), value: d.count }))} height={140} ariaLabel="Check-ins per day for the last 7 days" />
                <div className="mt-2 grid grid-cols-7 text-center text-[11px] text-gray-500">
                  {data.week.map((d) => (
                    <span key={d.day}>{new Date(`${d.day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })}</span>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        </>
      )}

      {kiosk && gym?.slug ? <QrPoster onClose={() => setParams({}, { replace: true })} /> : null}
    </div>
  );
}
