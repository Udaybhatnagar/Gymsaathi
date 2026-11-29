import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { rupee } from '../lib/format.js';
import { Input, LoadingBlock } from '../components/ui.jsx';
import QrImage from '../components/QrImage.jsx';
import Icon from '../components/Icon.jsx';
import { BrandMark } from '../components/Brand.jsx';

export default function PublicPay() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const [gym, setGym] = useState(null);
  const [error, setError] = useState(null);
  const [amount, setAmount] = useState(params.get('amount') || '');
  const [copied, setCopied] = useState(false);
  const payer = params.get('for') || '';

  useEffect(() => {
    api.get(`/public/gyms/${slug}`).then(setGym).catch((e) => setError(e.message));
  }, [slug]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6 text-center">
        <p className="text-gray-700">{error}</p>
      </div>
    );
  }
  if (!gym) return <LoadingBlock />;

  const amt = Math.max(0, Math.round(Number(amount) || 0));
  const upi = gym.upi_id
    ? `upi://pay?${new URLSearchParams({ pa: gym.upi_id, pn: gym.name, ...(amt ? { am: String(amt) } : {}), cu: 'INR', tn: `Gym fee${payer ? ` - ${payer}` : ''}` }).toString()}`
    : null;
  const confirmText = `Hi ${gym.name}, I have paid ${amt ? rupee(amt) : 'my fee'} by UPI${payer ? ` (for ${payer})` : ''}. Sharing the screenshot.`;

  return (
    <div className="min-h-screen bg-canvas px-5 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-3xl border border-gray-200 bg-white p-7 text-center">
          <BrandMark className="mx-auto size-18" />
          <h1 className="mt-4 text-xl font-extrabold">{gym.name}</h1>
          {gym.city ? <p className="text-sm text-muted">{gym.city}</p> : null}

          {!upi ? (
            <p className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">This gym has not added a UPI ID yet. Please pay at the front desk.</p>
          ) : (
            <>
              <div className="mt-6 text-sm text-muted">{payer ? `Gym fee for ${payer}` : 'Gym fee'}</div>
              {params.get('amount') ? (
                <div className="mt-1 text-4xl font-extrabold tracking-tight">{rupee(amt)}</div>
              ) : (
                <Input label="Amount" type="number" min="1" prefix="₹" value={amount} onChange={(e) => setAmount(e.target.value)} className="mx-auto mt-3 max-w-48 text-left" />
              )}

              <a href={upi} className="mt-6 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 text-base font-extrabold text-white hover:bg-brand-700">
                Pay {amt ? rupee(amt) : ''} with any UPI app
              </a>
              <p className="mt-2 text-xs text-muted">Opens Google Pay, PhonePe, Paytm or your bank app</p>

              <div className="mt-7 flex flex-col items-center border-t border-gray-100 pt-6">
                <p className="text-sm font-semibold">On a computer? Scan with your phone</p>
                <QrImage text={upi} size={180} label="UPI payment QR code" className="mt-3" />
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(gym.upi_id).then(() => setCopied(true))}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-mono text-sm text-gray-700 hover:bg-gray-100"
                >
                  {gym.upi_id} <Icon name={copied ? 'check' : 'copy'} className="size-4" />
                </button>
              </div>
            </>
          )}

          {gym.phone ? (
            <a
              href={`https://wa.me/91${gym.phone}?text=${encodeURIComponent(confirmText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-whatsapp text-sm font-semibold text-whatsapp hover:bg-emerald-50"
            >
              <Icon name="message" className="size-4" /> Paid? Tell the gym on WhatsApp
            </a>
          ) : null}
        </div>
        <p className="mt-5 text-center text-xs text-gray-500">Payments go directly to the gym’s UPI account. Powered by GymSaathi.</p>
      </div>
    </div>
  );
}
