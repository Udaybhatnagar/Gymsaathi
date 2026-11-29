import { useCallback, useState } from 'react';
import { api } from './api.js';
import { useAuth } from './auth.jsx';
import { useToast } from '../components/ui.jsx';
import WhatsAppQueue from '../components/WhatsAppQueue.jsx';

const TITLES = {
  reminder: 'Send renewal reminders',
  due: 'Ask for pending fees',
  receipt: 'Send receipt',
  welcome: 'Send welcome message',
  dropout: 'Send “We miss you”',
  winback: 'Invite them back',
  followup: 'Follow up on enquiry',
  custom: 'Send message',
};

/**
 * const wa = useWhatsApp();
 * wa.send('reminder', { member_ids: [1, 2] });   // or { payment_id }, { enquiry_id }
 * return <>{...}{wa.element}</>
 */
export function useWhatsApp() {
  const { gym } = useAuth();
  const toast = useToast();
  const [queue, setQueue] = useState(null);
  const [busy, setBusy] = useState(false);

  const send = useCallback(
    async (kind, target, { text } = {}) => {
      setBusy(true);
      try {
        if (gym?.whatsapp_mode === 'api') {
          const r = await api.post('/whatsapp/send', { kind, ...target, text });
          if (r.failed) toast(`${r.sent} sent, ${r.failed} failed: ${r.results.find((x) => !x.ok)?.error}`, 'error');
          else toast(`${r.sent} WhatsApp ${r.sent === 1 ? 'message' : 'messages'} sent`);
          return r;
        }
        const r = await api.post('/whatsapp/prepare', { kind, ...target, text });
        setQueue({ id: Date.now(), kind, title: TITLES[kind], items: r.items });
        return r;
      } catch (err) {
        toast(err.message, 'error');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [gym?.whatsapp_mode, toast],
  );

  const onOpened = useCallback((kind, item) => {
    api
      .post('/whatsapp/log', { kind, phone: item.phone, body: item.body, member_id: item.member_id, enquiry_id: item.enquiry_id })
      .catch(() => {});
  }, []);

  const element = <WhatsAppQueue key={queue?.id ?? 'none'} queue={queue} onClose={() => setQueue(null)} onOpened={onOpened} />;
  return { send, busy, element, automatic: gym?.whatsapp_mode === 'api' };
}
