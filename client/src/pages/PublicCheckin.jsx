import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { fmtDate } from '../lib/format.js';
import { BrandMark } from '../components/Brand.jsx';
import { Button, ErrorBlock, LoadingBlock, cx } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

export default function PublicCheckin() {
  const { slug } = useParams();
  return <CheckinForm key={slug} gymPath={`/public/gyms/${encodeURIComponent(slug)}`} />;
}

function CheckinForm({ gymPath }) {
  const { data: gym, error, reload } = useApi(gymPath);
  const [phone, setPhone] = useState('');
  const [submitError, setSubmitError] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 12_000);
    return () => clearTimeout(timer);
  }, [result]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setSubmitError(null);
    try {
      setResult(await api.post(`${gymPath}/checkin`, { phone }));
      setPhone('');
    } catch (err) {
      setSubmitError(err.message);
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const planNeedsHelp = result?.status === 'expired' || result?.status === 'no_plan';

  return (
    <main className="workspace-banner grid min-h-dvh place-items-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-md rounded-[28px] bg-white p-6 text-center shadow-2xl sm:p-9">
        <BrandMark className="mx-auto size-18" />
        {error ? <ErrorBlock error={error} onRetry={reload} /> : !gym ? <LoadingBlock label="Opening check-in…" /> : (
          <>
            <p className="mt-5 text-sm font-bold text-brand-700">{gym.name}</p>
            <h1 className="mt-1 font-display text-5xl leading-none font-extrabold uppercase">Member check-in</h1>

            {!result ? (
              <form onSubmit={submit} className="mt-7 text-left">
                <label htmlFor="kiosk-phone" className="block text-sm font-bold">Registered mobile number</label>
                <input
                  id="kiosk-phone"
                  ref={inputRef}
                  autoFocus
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  placeholder="98765 43210"
                  required
                  maxLength={25}
                  aria-invalid={submitError ? true : undefined}
                  aria-describedby={submitError ? 'checkin-error' : undefined}
                  className="mt-2 h-14 w-full rounded-xl border border-gray-300 bg-gray-50 px-4 text-lg font-semibold outline-none focus:border-brand-500 focus:ring-3 focus:ring-brand-100"
                />
                {submitError ? <p id="checkin-error" role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{submitError}</p> : null}
                <Button type="submit" size="lg" icon="check" loading={busy} disabled={!phone.trim()} className="mt-4 w-full">
                  Check in
                </Button>
              </form>
            ) : (
              <>
                <div role="status" className={cx('mt-7 rounded-2xl p-5', planNeedsHelp ? 'bg-amber-50' : 'bg-emerald-50')}>
                  <span className={cx('mx-auto grid size-11 place-items-center rounded-full', planNeedsHelp ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800')}>
                    <Icon name="check" className="size-6" strokeWidth={2.5} />
                  </span>
                  <h2 className="mt-3 text-xl font-extrabold">{result.already ? 'Already checked in today' : `You’re checked in, ${result.name}`}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-gray-700">
                    {result.status === 'expired'
                      ? `Your plan ended on ${fmtDate(result.plan_end, { year: true })}. Please renew at the front desk.`
                      : result.status === 'no_plan'
                        ? 'Please visit the front desk to set up a membership plan.'
                        : result.status === 'expiring'
                          ? `Your plan ends on ${fmtDate(result.plan_end, { year: true })}.`
                          : 'Have a great workout!'}
                  </p>
                </div>
                <Button variant="secondary" className="mt-5 w-full" onClick={() => setResult(null)}>Next check-in</Button>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
