import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useApi } from '../lib/useApi.js';
import { fmtDate } from '../lib/format.js';
import { Avatar, Button, Card, Chip, EmptyState, ErrorBlock, Input, LoadingBlock, Modal, PageHeader, cx, useToast } from '../components/ui.jsx';

function AccessSwitch({ label, detail, checked, onChange }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-2.5">
      <span>
        <span className="block text-sm font-bold">{label}</span>
        {detail ? <span className="block text-xs leading-relaxed text-muted">{detail}</span> : null}
      </span>
      <span className="relative shrink-0">
        <input role="switch" aria-label={label} type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
        <span aria-hidden="true" className="block h-6 w-11 rounded-full bg-gray-300 transition-colors peer-checked:bg-emerald-700 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-700 peer-focus-visible:ring-offset-2 after:absolute after:top-1 after:left-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
      </span>
    </label>
  );
}

function StaffModal({ open, onClose, person, onSaved, permissionOptions }) {
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(person ? { name: person.name, email: person.email, phone: person.phone || '', active: person.active, password: '', permissions: person.permissions ?? [] }
      : { name: '', email: '', phone: '', active: true, password: '', permissions: [] });
  }, [open, person]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const self = person?.id === user?.id;
  const isStaff = !person || person.role !== 'owner';

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { permissions, ...fields } = form;
      const body = { ...fields, ...(isStaff ? { permissions } : {}) };
      const res = person ? await api.put(`/staff/${person.id}`, body) : await api.post('/staff', body);
      toast(person ? 'Saved' : res.active ? `${res.name} can now log in` : `${res.name} was added with sign-in disabled`);
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      focusFirstField={false}
      title={person ? `Edit ${person.name}` : 'Add staff'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="staff-form" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form id="staff-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error ? <div className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800 sm:col-span-2">{error}</div> : null}
        <Input label="Name *" value={form.name || ''} onChange={set('name')} required />
        <Input label="Mobile number" value={form.phone || ''} onChange={set('phone')} inputMode="tel" />
        <Input label="Email (used to log in) *" type="email" value={form.email || ''} onChange={set('email')} required disabled={Boolean(person)} className="sm:col-span-2" />
        <Input
          label={person ? 'New password' : 'Password *'}
          type="password"
          value={form.password || ''}
          onChange={set('password')}
          required={!person}
          minLength={8}
          autoComplete="new-password"
          hint={person ? 'Leave empty to keep the current password' : 'At least 8 characters. Share it with them privately.'}
          className="sm:col-span-2"
        />
        {isStaff && !self ? (
          <fieldset className="divide-y divide-gray-100 rounded-xl border border-gray-200 px-3 sm:col-span-2">
            <legend className="px-1 text-sm font-extrabold">Staff access</legend>
            <AccessSwitch label="Can sign in" checked={form.active === true} onChange={() => setForm((f) => ({ ...f, active: !f.active }))} />
            {permissionOptions.map(({ key, label, detail }) => (
              <AccessSwitch key={key} label={label} detail={detail} checked={Boolean(form.permissions?.includes(key))}
                onChange={() => setForm((f) => ({
                  ...f, permissions: f.permissions.includes(key) ? f.permissions.filter((permission) => permission !== key) : [...f.permissions, key],
                }))} />
            ))}
          </fieldset>
        ) : null}
      </form>
    </Modal>
  );
}

export default function Staff() {
  const { gym, isOwner, user } = useAuth();
  const { data, loading, error, reload } = useApi('/staff');
  const [modal, setModal] = useState(undefined); // undefined closed, null new, object edit
  const people = data?.items.map((person) => gym?.is_demo
    ? { ...person, name: person.name.replace(/ \(Trainer\)$/i, '') }
    : person);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Staff"
        subtitle="Manage staff accounts and what each person can do."
        actions={
          isOwner && data?.permission_options ? (
            <Button icon="plus" onClick={() => setModal(null)}>
              Add staff
            </Button>
          ) : null
        }
      />
      <Card>
        {error ? (
          <ErrorBlock error={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock />
        ) : !people?.length ? (
          <EmptyState icon="users" title="No staff yet" />
        ) : (
          <ul className="divide-y divide-gray-100">
            {people.map((p) => (
              <li key={p.id} className={cx('flex flex-wrap items-center gap-4 px-5 py-4', !p.active && 'opacity-60')}>
                <Avatar name={p.name} className="size-11" />
                <div className="min-w-0 flex-[1_1_220px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{p.name}</span>
                    {p.id === user?.id ? <Chip className="bg-gray-100 text-gray-700">You</Chip> : null}
                    {!p.active ? <Chip className="bg-red-100 text-red-800">Blocked</Chip> : null}
                  </div>
                  <div className="text-[13px] text-muted">
                    {p.email}
                    {p.phone ? ` · ${p.phone}` : ''}
                  </div>
                </div>
                <div className="w-40 text-sm">
                  <div className="font-semibold">{p.role === 'owner' ? 'Owner' : 'Staff'}</div>
                  <div className="text-xs text-muted">Since {fmtDate(p.created_at.slice(0, 10), { year: true })}</div>
                </div>
                {isOwner && data.permission_options && (p.role !== 'owner' || p.id === user?.id) ? (
                  <Button variant="secondary" size="sm" icon="edit" onClick={() => setModal(p)}>
                    Edit
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <StaffModal open={modal !== undefined} person={modal} onClose={() => setModal(undefined)} onSaved={reload}
        permissionOptions={data?.permission_options ?? []} />
    </div>
  );
}
