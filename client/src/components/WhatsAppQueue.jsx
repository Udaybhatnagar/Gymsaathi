import { useState } from 'react';
import { Avatar, Button, Modal, Textarea, cx } from './ui.jsx';
import Icon from './Icon.jsx';

const waLink = (phone, text) => `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;

/**
 * Free click-to-WhatsApp sender. Each row opens WhatsApp with the message typed in;
 * the owner just presses send. queue = { kind, title, items: [{ name, phone, body, member_id, enquiry_id }] }
 */
export default function WhatsAppQueue({ queue, onClose, onOpened }) {
  // The parent gives each new queue a new key, so this state starts fresh every time.
  const [items, setItems] = useState(() => (queue ? queue.items.map((i) => ({ ...i })) : []));
  const [done, setDone] = useState({});

  if (!queue) return null;
  const single = items.length === 1;
  const sentCount = Object.keys(done).length;
  const nextIndex = items.findIndex((_, i) => !done[i]);

  const open = (i) => {
    setDone((d) => ({ ...d, [i]: true }));
    onOpened?.(queue.kind, items[i]);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={queue.title || 'Send on WhatsApp'}
      subtitle={single ? 'Check the message, then tap the button. WhatsApp opens with it typed in.' : `Tap each button. WhatsApp opens with the message typed in — just press send. ${sentCount} of ${items.length} opened.`}
      size={single ? 'md' : 'lg'}
      footer={
        <Button variant={sentCount === items.length ? 'primary' : 'secondary'} onClick={onClose}>
          {sentCount === items.length ? 'All done' : 'Close'}
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-muted">No one to message.</p>
      ) : single ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Avatar name={items[0].name} />
            <div>
              <div className="font-bold">{items[0].name}</div>
              <div className="text-sm text-muted">+91 {items[0].phone}</div>
            </div>
          </div>
          <Textarea
            label="Message"
            rows={6}
            value={items[0].body}
            onChange={(e) => setItems([{ ...items[0], body: e.target.value }])}
          />
          <a
            href={waLink(items[0].phone, items[0].body)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => open(0)}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-whatsapp px-5 font-semibold text-white hover:bg-whatsapp-dark"
          >
            <Icon name="message" className="size-5" />
            {done[0] ? 'Opened — open again' : 'Open WhatsApp'}
          </a>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-100">
          {items.map((it, i) => (
            <li key={`${it.member_id || it.enquiry_id}-${i}`} className={cx('flex flex-wrap items-center gap-3 py-3', done[i] && 'opacity-60')}>
              <Avatar name={it.name} />
              <div className="min-w-0 flex-1 basis-48">
                <div className="font-semibold">{it.name}</div>
                <p className="line-clamp-2 text-[13px] text-muted">{it.body}</p>
              </div>
              <a
                href={waLink(it.phone, it.body)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => open(i)}
                className={cx(
                  'inline-flex h-10 items-center gap-2 rounded-lg px-3.5 text-[13px] font-semibold',
                  done[i] ? 'border border-gray-300 text-gray-700' : i === nextIndex ? 'bg-whatsapp text-white hover:bg-whatsapp-dark' : 'border border-whatsapp text-whatsapp hover:bg-emerald-50',
                )}
              >
                <Icon name={done[i] ? 'check' : 'message'} className="size-4" />
                {done[i] ? 'Opened' : 'Open WhatsApp'}
              </a>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
