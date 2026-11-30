import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { STATUS, initials } from '../lib/format.js';

export const cx = (...c) => c.filter(Boolean).join(' ');

/* ---------- Buttons ---------- */
const VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-300',
  secondary: 'border border-gray-300 bg-white text-gray-900 hover:bg-gray-50 disabled:text-gray-400',
  ghost: 'text-gray-700 hover:bg-gray-100',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300',
  whatsapp: 'bg-whatsapp text-white hover:bg-whatsapp-dark disabled:opacity-60',
  dark: 'bg-white text-brand-900 hover:bg-brand-50',
  outlineLight: 'border border-brand-500 text-white hover:bg-white/10',
};
const SIZES = {
  sm: 'h-9 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-11 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-5 text-[15px] gap-2 rounded-xl',
};

export function Button({ variant = 'primary', size = 'md', icon, loading, disabled, className, children, type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      disabled={loading || disabled}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner className="size-4" /> : icon ? <Icon name={icon} className="size-4" /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, className, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx('inline-flex size-10 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900', className)}
      {...props}
    >
      <Icon name={icon} className="size-5" />
    </button>
  );
}

export function Spinner({ className = 'size-5' }) {
  return (
    <svg className={cx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* ---------- Layout bits ---------- */
export function Card({ className, children, ...props }) {
  return (
    <div className={cx('rounded-2xl border border-gray-200/90 bg-white shadow-sm shadow-slate-900/[0.035]', className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className }) {
  return (
    <div className={cx('flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-4', className)}>
      <div className="min-w-0">
        <h2 className="text-base font-extrabold">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2.5">{actions}</div> : null}
    </div>
  );
}

export function KpiCard({ label, value, note, noteTone = 'muted', icon }) {
  const tones = { muted: 'text-muted', good: 'text-emerald-700', warn: 'text-amber-700', bad: 'text-red-700' };
  return (
    <Card className="px-3 py-4 sm:px-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-muted">{label}</span>
        {icon ? <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 sm:size-9"><Icon name={icon} className="size-[18px]" /></span> : null}
      </div>
      <div className="mt-1.5 text-2xl leading-tight font-extrabold tracking-tight wrap-anywhere tabular-nums sm:text-[28px]">{value}</div>
      {note ? <div className={cx('mt-1 text-xs font-semibold', tones[noteTone])}>{note}</div> : null}
    </Card>
  );
}

export function EmptyState({ icon = 'info', title, text, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <Icon name={icon} className="size-6" />
      </div>
      <h3 className="mt-4 font-bold">{title}</h3>
      {text ? <p className="mt-1 max-w-sm text-sm text-muted">{text}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function LoadingBlock({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-muted">
      <Spinner /> {label}
    </div>
  );
}

export function ErrorBlock({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <Icon name="alert" className="size-6 text-red-600" />
      <p className="text-sm text-gray-700">{error?.message || 'Something went wrong.'}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" icon="refresh" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function Avatar({ name, className }) {
  return (
    <div className={cx('flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[13px] font-bold text-brand-800', className)}>
      {initials(name) || '?'}
    </div>
  );
}

export function Chip({ className, children }) {
  return <span className={cx('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap', className)}>{children}</span>;
}

export function StatusChip({ status }) {
  const s = STATUS[status] || STATUS.no_plan;
  return <Chip className={s.className}>{s.label}</Chip>;
}

/** Pill buttons for filters: options = [{ value, label, count }] */
export function FilterPills({ options, value, onChange, label = 'Filter' }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cx(
              'h-9 rounded-full px-3.5 text-[13px] transition-colors',
              on ? 'bg-gray-900 font-semibold text-white' : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50',
            )}
          >
            {o.label}
            {o.count !== undefined ? <span className={cx('ml-1.5', on ? 'text-gray-300' : 'text-gray-500')}>{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-gray-200">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          type="button"
          aria-selected={t.value === value}
          onClick={() => onChange(t.value)}
          className={cx(
            '-mb-px border-b-2 px-4 py-3 text-sm whitespace-nowrap',
            t.value === value ? 'border-brand-600 font-bold text-brand-700' : 'border-transparent text-gray-600 hover:text-gray-900',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Pagination({ page, limit, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3 text-sm text-muted">
      <span>
        Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" icon="chevronLeft" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Previous
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

/* ---------- Form controls ---------- */
const inputBase =
  'w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 text-base text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-brand-500 focus:ring-3 focus:ring-brand-100 disabled:bg-gray-50 sm:text-sm';

export function Field({ label, hint, error, children, className, htmlFor }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {label ? (
        <label htmlFor={htmlFor} className="text-[13px] font-semibold text-gray-800">
          {label}
        </label>
      ) : null}
      {children}
      {error ? <p className="text-xs font-medium text-red-700">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function Input({ label, hint, error, className, inputClassName, prefix, suffix, ...props }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={id}>
      <div className="relative">
        {prefix ? <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-gray-500">{prefix}</span> : null}
        <input id={id} className={cx(inputBase, 'h-11', prefix && 'pl-8', suffix && 'pr-12', inputClassName)} {...props} />
        {suffix ? <span className="absolute inset-y-0 right-1 flex items-center">{suffix}</span> : null}
      </div>
    </Field>
  );
}

export function Select({ label, hint, error, className, children, ...props }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={id}>
      <select id={id} className={cx(inputBase, 'h-11 pr-8')} {...props}>
        {children}
      </select>
    </Field>
  );
}

export function Textarea({ label, hint, error, className, rows = 3, ...props }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={id}>
      <textarea id={id} rows={rows} className={cx(inputBase, 'py-2.5 leading-relaxed')} {...props} />
    </Field>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search', className, label = 'Search' }) {
  return (
    <div className={cx('relative', className)}>
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
      <input
        type="search"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cx(inputBase, 'h-10 pl-9')}
      />
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', focusFirstField = true }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && closeRef.current?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const body = ref.current?.querySelector('[data-modal-body]');
    const field = focusFirstField ? body?.querySelector('input:not([readonly]), select, textarea') : null;
    (field || ref.current?.querySelector('button'))?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, focusFirstField]);
  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-gray-900/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={cx('flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:rounded-2xl sm:pb-0', widths[size])}>
        <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-extrabold">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
          </div>
          <IconButton icon="x" label="Close" onClick={onClose} disabled={!onClose} className="-mt-1 -mr-2 disabled:cursor-not-allowed disabled:opacity-45" />
        </div>
        <div data-modal-body className="overflow-y-auto px-5 py-5">
          {children}
        </div>
        {footer ? <div className="flex flex-wrap justify-end gap-2.5 border-t border-gray-200 px-5 py-4">{footer}</div> : null}
      </div>
    </div>
  );
}

/* ---------- Toasts ---------- */
const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, tone = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  const tones = { success: 'bg-gray-900 text-white', error: 'bg-red-700 text-white', info: 'bg-brand-800 text-white' };
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div key={t.id} className={cx('pointer-events-auto flex max-w-md items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg', tones[t.tone])}>
            <Icon name={t.tone === 'error' ? 'alert' : 'check'} className="size-4 shrink-0" />
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/* ---------- Confirm ---------- */
export function ConfirmDialog({ open, title, text, confirmLabel = 'Delete', tone = 'danger', onConfirm, onClose, loading }) {
  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" disabled={loading} onClick={onClose}>
            Cancel
          </Button>
          <Button variant={tone} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-gray-700">{text}</p>
    </Modal>
  );
}

/* ---------- Simple bar chart ---------- */
export function BarChart({ data, valueKey = 'value', labelKey = 'label', height = 160, highlightLast = true, format = (v) => v, ariaLabel, dark = false }) {
  const max = Math.max(1, ...data.map((d) => d[valueKey]));
  return (
    <div role="img" aria-label={ariaLabel} className={cx('flex items-end', dark ? 'gap-0.5 sm:gap-1' : 'gap-1.5')} style={{ height }}>
      {data.map((d, i) => {
        const h = Math.max(2, Math.round((d[valueKey] / max) * 100));
        const last = highlightLast && i === data.length - 1;
        const label = `${d[labelKey]} · ${format(d[valueKey])}`;
        return (
          <div key={i} title={label} className="group relative flex h-full min-w-0 flex-1 items-end">
            <div
              className={cx(
                'w-full rounded-t-md',
                dark ? (last ? 'bg-signal' : 'bg-brand-300/70 group-hover:bg-brand-200') : (last ? 'bg-brand-600' : 'bg-brand-200 group-hover:bg-brand-300'),
              )}
              style={{ height: `${h}%` }}
            />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md bg-gray-900 px-2 py-1 text-[11px] whitespace-nowrap text-white group-hover:block">
              {label}
            </div>
          </div>
        );
      })}
    </div>
  );
}
