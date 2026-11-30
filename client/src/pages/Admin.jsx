import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Brand.jsx';
import Icon from '../components/Icon.jsx';
import QrImage from '../components/QrImage.jsx';
import AdminTraffic from '../components/AdminTraffic.jsx';
import { BillingForm, CopyButton, CredentialsDialog, GymForm } from '../components/AdminDialogs.jsx';
import { Avatar, Button, Card, CardHeader, Chip, ConfirmDialog, EmptyState, ErrorBlock, FilterPills, Input, KpiCard, LoadingBlock, SearchInput, useToast } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { checkinUrl } from '../lib/checkinUrl.js';
import { fmtDate, methodLabel, rupee } from '../lib/format.js';

const ACCESS = {
  active: { label: 'Active', color: 'bg-emerald-100 text-emerald-800' },
  suspended: { label: 'Suspended', color: 'bg-amber-100 text-amber-800' },
  archived: { label: 'Archived', color: 'bg-gray-100 text-gray-700' },
};
const ACTIONS = {
  suspended: { label: 'Suspend login', text: 'The owner and staff will be signed out. The check-in link will be paused.' },
  active: { label: 'Restore login', text: 'The owner and staff will be able to sign in again. The check-in link will work again.' },
  archived: { label: 'Archive gym', text: 'This gym will move to the Archived filter. Its records and payment history will be kept.' },
};
const RESTORE = { label: 'Restore from archive', text: 'The gym returns to the directory with login still suspended.' };
const FILTERS = [
  { value: 'all', label: 'All gyms' }, { value: 'due', label: 'Payment due' },
  { value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }, { value: 'archived', label: 'Archived' },
];
const SECTIONS = [
  { value: 'gyms', label: 'Gym directory' },
  { value: 'traffic', label: 'Website traffic' },
];

function request(path, options) {
  return api(`/admin${path}`, { ...options, useGymSession: false });
}

function useAdminData(path, revision, onExpired) {
  const [result, setResult] = useState({});
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ path, data });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error.status === 401) onExpired();
        else setResult({ path, error });
      });
    return () => controller.abort();
  }, [path, revision, onExpired]);
  return result.path === path ? result : {};
}

function AdminLogin({ onLogin, initialError }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError || '');

  async function signIn(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin(await request('/login', { method: 'POST', body: Object.fromEntries(new FormData(event.currentTarget)) }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="workspace-banner grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6"><Logo light /></div>
        <Card className="p-6 sm:p-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">Platform admin</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">Manage GymSaathi accounts, subscriptions and access.</p>
          <form onSubmit={signIn} className="mt-6 flex flex-col gap-4">
            {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</p> : null}
            <Input label="Admin email" name="email" type="email" autoComplete="username" required />
            <Input label="Admin password" name="password" type="password" autoComplete="current-password" required />
            <Button type="submit" loading={busy}>Sign in as admin</Button>
          </form>
        </Card>
        <Link to="/login" className="mt-5 inline-flex text-sm font-semibold text-slate-200 hover:text-signal">Gym owner login</Link>
      </div>
    </main>
  );
}

function AccessChip({ status }) {
  const access = ACCESS[status];
  return <Chip className={access.color}>{access.label}</Chip>;
}

function BillingChip({ paid, overdue, billed = true }) {
  if (!billed) return <Chip className="bg-gray-100 text-gray-700">Unbilled</Chip>;
  if (paid) return <Chip className="bg-emerald-100 text-emerald-800">Paid</Chip>;
  return <Chip className={overdue ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}>{overdue ? 'Overdue' : 'Payment due'}</Chip>;
}

function Directory({ overview, onOpen, onAdd }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const { gyms, plans, today } = overview;
  const term = search.trim().toLowerCase();
  const managed = gyms.filter((gym) => gym.platform_status !== 'archived');
  const results = (filter === 'archived' ? gyms.filter((gym) => gym.platform_status === 'archived') : managed)
    .filter((gym) => {
      const matchesFilter = filter === 'all' || filter === 'archived' || (filter === 'due' ? gym.amount_due > 0 : gym.platform_status === filter);
      const matchesSearch = [gym.name, gym.owner_name, gym.owner_phone, gym.owner_email, gym.slug].some((field) => field?.toLowerCase().includes(term));
      return matchesFilter && matchesSearch;
    });
  const outstanding = managed.reduce((sum, gym) => sum + gym.amount_due, 0);
  const collected = gyms.reduce((sum, gym) => sum + gym.collected_this_month, 0);

  return <>
    <section className="workspace-banner rounded-3xl px-6 py-7 text-white sm:px-8 sm:py-9">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="font-display text-5xl leading-none font-extrabold uppercase sm:text-6xl">Gym directory</h1>
          <p className="mt-3 text-sm text-slate-300 sm:text-base">Manage owner logins, attendance links and subscriptions.</p>
        </div>
        <Button icon="plus" onClick={onAdd} className="bg-signal! text-ink! hover:bg-[#edffa9]!">Add gym</Button>
      </div>
    </section>
    <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <KpiCard label="Active gyms" icon="home" value={managed.filter((gym) => gym.platform_status === 'active').length} />
      <KpiCard label="Gyms with payment due" icon="clock" value={managed.filter((gym) => gym.amount_due > 0).length} />
      <KpiCard label="Outstanding" icon="wallet" value={rupee(outstanding)} />
      <KpiCard label="Collected this month" icon="bars" value={rupee(collected)} />
    </div>
    <Card className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 p-4 sm:p-5">
        <FilterPills label="Filter gyms" options={FILTERS} value={filter} onChange={setFilter} />
        <SearchInput label="Search gyms" placeholder="Gym, owner, phone or email" value={search} onChange={setSearch} className="w-full sm:w-65" />
      </div>
      {results.length ? (
        <ul className="divide-y divide-gray-100">
          {results.map((gym) => (
            <li key={gym.id} className="grid items-center gap-x-4 gap-y-3 px-4 py-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={gym.name} />
                <div className="min-w-0">
                  <h2 className="truncate font-extrabold">{gym.name}</h2>
                  <p className="truncate text-sm text-muted">{[gym.owner_name, gym.owner_phone].filter(Boolean).join(' · ') || 'No owner contact'}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-sm font-semibold">{plans[gym.plan_tier]?.name || 'Trial'}</span>
                <AccessChip status={gym.platform_status} />
                <BillingChip billed={Boolean(gym.period_end)} paid={gym.amount_due === 0} overdue={gym.next_due_on < today} />
                {gym.amount_due > 0 ? <span className="text-sm font-semibold tabular-nums">{rupee(gym.amount_due)}</span> : null}
              </div>
              <Button variant="secondary" size="sm" aria-label={`Manage ${gym.name}`} onClick={() => onOpen(gym.id)} className="justify-self-start sm:justify-self-end">Manage gym</Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="home" title={search || filter !== 'all' ? 'No matching gyms' : 'No gyms added yet'}
          text={search || filter !== 'all' ? 'Try a different search or filter.' : 'Create a gym to set up its owner login and first invoice.'} />
      )}
    </Card>
  </>;
}

function reminderUrl(gym) {
  const phone = gym.owner_phone?.replace(/\D/g, '');
  if (!phone || !/^(?:91)?[6-9]\d{9}$/.test(phone) || !gym.amount_due) return null;
  const greeting = gym.owner_name ? `Hi ${gym.owner_name},` : 'Hi,';
  const due = gym.next_due_on ? ` The earliest payment date is ${fmtDate(gym.next_due_on, { year: true })}.` : '';
  const message = `${greeting} your GymSaathi subscription for ${gym.name} has ${rupee(gym.amount_due)} outstanding.${due} Please reply here to arrange payment. Thank you.`;
  return `https://wa.me/91${phone.slice(-10)}?text=${encodeURIComponent(message)}`;
}

function GymDetails({ data, overview, onAction, onBack }) {
  const { gym, invoices } = data;
  const { plans, app_url: appUrl, today } = overview;
  const qrLink = checkinUrl({ ...gym, app_url: appUrl }, window.location.origin).href;
  const remind = reminderUrl(gym);
  const plan = plans[gym.plan_tier];
  const archived = gym.platform_status === 'archived';

  return <>
    <Button variant="ghost" size="sm" icon="chevronLeft" className="-ml-3 mb-3" onClick={onBack}>All gyms</Button>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{gym.name}</h1>
          <AccessChip status={gym.platform_status} />
        </div>
        <p className="mt-2 text-sm text-muted">{[plan?.name || 'Trial', gym.city].filter(Boolean).join(' · ')}</p>
      </div>
      <Button variant="secondary" icon="edit" onClick={() => onAction({ kind: 'edit', gym })}>Edit gym</Button>
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader title="Owner account" />
        <div className="p-5">
          <dl className="grid gap-3 text-sm">
            <div><dt className="text-muted">Owner</dt><dd className="font-semibold">{gym.owner_name || '—'}</dd></div>
            <div><dt className="text-muted">Login email</dt><dd className="font-semibold wrap-anywhere">{gym.owner_email || '—'}</dd></div>
            <div><dt className="text-muted">Mobile number</dt><dd className="font-semibold">{gym.owner_phone || '—'}</dd></div>
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            {!archived && gym.owner_email ? <Button variant="secondary" size="sm" icon="shield" onClick={() => onAction({ kind: 'reset', gym })}>Reset owner password</Button> : null}
            {gym.platform_status === 'active' ? <Button variant="secondary" size="sm" onClick={() => onAction({ kind: 'access', gym, target: 'suspended' })}>Suspend login</Button> : null}
            {gym.platform_status === 'suspended' ? <Button size="sm" onClick={() => onAction({ kind: 'access', gym, target: 'active' })}>Restore login</Button> : null}
            {archived
              ? <Button variant="secondary" size="sm" onClick={() => onAction({ kind: 'access', gym, target: 'suspended' })}>Restore from archive</Button>
              : <Button variant="ghost" size="sm" onClick={() => onAction({ kind: 'access', gym, target: 'archived' })}>Archive gym</Button>}
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader title="Attendance QR" subtitle="This link belongs to this gym." />
        <div className="flex flex-wrap items-center gap-4 p-5">
          <QrImage text={qrLink} size={114} label={`Attendance QR code for ${gym.name}`} className="rounded-lg border border-gray-200" />
          <div className="min-w-0 flex-1 basis-48">
            <a className="text-sm font-semibold wrap-anywhere text-brand-700 hover:underline" href={qrLink} target="_blank" rel="noreferrer">{qrLink}</a>
            <div className="mt-3"><CopyButton text={qrLink} label="Copy QR link" /></div>
            {gym.platform_status !== 'active' ? <p className="mt-2 text-xs text-muted">Attendance is paused while this gym’s login is inactive.</p> : null}
          </div>
        </div>
      </Card>
    </div>
    <Card className="mt-5">
      <CardHeader title="Subscription billing" subtitle={`${rupee(gym.amount_due)} outstanding`} action={
        <div className="flex flex-wrap gap-2">
          {remind ? <a href={remind} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white hover:bg-emerald-800">
            <Icon name="message" className="size-4" /> WhatsApp reminder
          </a> : null}
          {plan && !archived ? <Button icon="plus" size="sm" onClick={() => onAction({ kind: 'bill', gym })}>New billing period</Button> : null}
        </div>} />
      {invoices.length ? (
        <ul className="divide-y divide-gray-100">
          {invoices.map((invoice) => (
            <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="font-bold">{plans[invoice.plan_tier].name} · {rupee(invoice.amount)}</p>
                <p className="mt-1 text-sm text-muted">{fmtDate(invoice.period_start, { year: true })} – {fmtDate(invoice.period_end, { year: true })}</p>
                <p className="mt-1 text-xs wrap-anywhere text-muted">
                  {invoice.paid_on ? `Paid on ${fmtDate(invoice.paid_on, { year: true })} via ${methodLabel(invoice.paid_method)}${invoice.reference ? ` · ${invoice.reference}` : ''}` : `Due ${fmtDate(invoice.due_on, { year: true })}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <BillingChip paid={Boolean(invoice.paid_on)} overdue={invoice.due_on < today} />
                {!invoice.paid_on ? <Button variant="secondary" size="sm" onClick={() => onAction({ kind: 'pay', gym, invoice })}>Record payment</Button> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : <EmptyState icon="wallet" title="No invoices yet" text={plan ? 'Start a billing period to track this gym’s subscription.' : 'Choose a plan in Edit gym to start billing.'} />}
    </Card>
  </>;
}

function AdminWorkspace({ admin, onExpired }) {
  const toast = useToast();
  const [section, setSection] = useState('gyms');
  const [revision, setRevision] = useState(0);
  const [trafficRevision, setTrafficRevision] = useState(0);
  const [range, setRange] = useState('week');
  const [selected, setSelected] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const overview = useAdminData('/gyms', revision, onExpired);
  const detail = useAdminData(selected === null ? null : `/gyms/${selected}`, revision, onExpired);
  const traffic = useAdminData(section === 'traffic' ? `/traffic?range=${range}` : null, trafficRevision, onExpired);
  const reload = () => setRevision((v) => v + 1);
  const close = () => setDialog(null);

  async function mutate(path, method, body) {
    try {
      return await request(path, { method, body });
    } catch (err) {
      if (err.status === 401) onExpired();
      throw err;
    }
  }

  async function saveGym(body) {
    const edit = dialog.kind === 'edit';
    const result = await mutate(edit ? `/gyms/${dialog.gym.id}` : '/gyms', edit ? 'PUT' : 'POST', body);
    reload();
    if (edit) {
      toast('Gym details saved');
      close();
    } else {
      setSelected(result.id);
      setDialog({ kind: 'credentials', credentials: result.credentials });
      toast('Gym created');
    }
  }

  async function saveBilling(body) {
    const { gym, invoice } = dialog;
    const path = `/gyms/${gym.id}/invoices`;
    await mutate(invoice ? `${path}/${invoice.id}/payment` : path, invoice ? 'PATCH' : 'POST', body);
    reload();
    toast(invoice ? 'Payment recorded' : 'Invoice created');
    close();
  }

  async function confirm() {
    setConfirming(true);
    try {
      if (dialog.kind === 'reset') {
        const result = await mutate(`/gyms/${dialog.gym.id}/reset-password`, 'POST', {});
        setDialog({ kind: 'credentials', credentials: result.credentials });
      } else {
        await mutate(`/gyms/${dialog.gym.id}/access`, 'PATCH', { status: dialog.target });
        close();
        toast('Gym access updated');
      }
      reload();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setConfirming(false);
    }
  }

  async function signOut() {
    try {
      await request('/logout', { method: 'POST', body: {} });
      onExpired();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  const action = dialog?.kind === 'access' ? (dialog.gym.platform_status === 'archived' ? RESTORE : ACTIONS[dialog.target]) : null;
  const data = overview.data;
  const activeError = overview.error || (selected !== null && detail.error);

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Logo light />
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-300 md:inline">{admin.email}</span>
            <Button size="sm" variant="outlineLight" onClick={signOut}>Sign out</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-9">
        <div className="mb-4">
          <FilterPills options={SECTIONS} value={section} onChange={setSection} label="Platform admin sections" />
        </div>
        <div hidden={section !== 'gyms'}>
          {activeError ? <ErrorBlock error={activeError} onRetry={reload} /> : !data || (selected !== null && !detail.data) ? <LoadingBlock /> : selected === null ? (
            <Directory overview={data} onOpen={setSelected} onAdd={() => setDialog({ kind: 'add' })} />
          ) : (
            <GymDetails overview={data} data={detail.data} onAction={setDialog} onBack={() => setSelected(null)} />
          )}
        </div>
        {section === 'traffic' ? <AdminTraffic report={traffic} range={range} onRange={setRange}
          onReload={() => setTrafficRevision((current) => current + 1)} /> : null}
      </main>
      {dialog && data ? <>
        {['add', 'edit'].includes(dialog.kind) ? <GymForm gym={dialog.gym} plans={data.plans} today={data.today} onSave={saveGym} onClose={close} /> : null}
        {['bill', 'pay'].includes(dialog.kind) ? <BillingForm gym={dialog.gym} invoice={dialog.invoice} plan={data.plans[dialog.gym.plan_tier]} today={data.today} onSave={saveBilling} onClose={close} /> : null}
        {dialog.kind === 'credentials' ? <CredentialsDialog credentials={dialog.credentials}
          loginUrl={new URL('/login', checkinUrl({ slug: '', app_url: data.app_url }, window.location.origin)).href} onClose={close} /> : null}
        {dialog.kind === 'reset' ? <ConfirmDialog open title="Reset owner password?" text="This signs the owner out and generates a new temporary password."
          confirmLabel="Reset password" loading={confirming} onConfirm={confirm} onClose={close} /> : null}
        {action ? <ConfirmDialog open title={action.label} text={action.text} confirmLabel={action.label}
          tone={dialog.target === 'active' || action === RESTORE ? 'primary' : 'danger'} loading={confirming} onConfirm={confirm} onClose={close} /> : null}
      </> : null}
    </div>
  );
}

export default function Admin() {
  const [session, setSession] = useState(undefined);
  const [error, setError] = useState('');
  const clearSession = useCallback(() => setSession(null), []);

  useEffect(() => {
    const controller = new AbortController();
    request('/me', { signal: controller.signal })
      .then((admin) => { if (!controller.signal.aborted) setSession(admin); })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err.status !== 401) setError(err.message);
        setSession(null);
      });
    return () => controller.abort();
  }, []);

  if (session === undefined) return <LoadingBlock label="Opening platform admin…" />;
  if (!session) return <AdminLogin onLogin={setSession} initialError={error} />;
  return <AdminWorkspace admin={session} onExpired={clearSession} />;
}
