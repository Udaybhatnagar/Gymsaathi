import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useApi } from '../lib/useApi.js';
import { ROLES, fmtDate } from '../lib/format.js';
import { Avatar, Button, Card, Chip, EmptyState, ErrorBlock, Input, LoadingBlock, Modal, PageHeader, Select, cx, useToast } from '../components/ui.jsx';

const ROLE_HELP = {
  owner: 'Full access, including settings, plans and deleting records',
  staff: 'Members, payments, attendance and leads',
  trainer: 'Same as front desk, and can be assigned to members',
};

function StaffModal({ open, onClose, person, onSaved }) {
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(person ? { name: person.name, email: person.email, phone: person.phone || '', role: person.role, active: person.active, password: '' } : { name: '', email: '', phone: '', role: 'staff', active: true, password: '' });
  }, [open, person]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const self = person?.id === user?.id;

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = { ...form, active: form.active === true || form.active === 'true' };
      const res = person ? await api.put(`/staff/${person.id}`, body) : await api.post('/staff', body);
      toast(person ? 'Saved' : `${res.name} can now log in`);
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
      title={person ? `Edit ${person.name}` : 'Add staff or trainer'}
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
        <Select label="Role" value={form.role || 'staff'} onChange={set('role')} disabled={self} hint={ROLE_HELP[form.role || 'staff']}>
          <option value="staff">{ROLES.staff}</option>
          <option value="trainer">{ROLES.trainer}</option>
          <option value="owner">{ROLES.owner}</option>
        </Select>
        {person ? (
          <Select label="Access" value={String(form.active)} onChange={set('active')} disabled={self}>
            <option value="true">Can log in</option>
            <option value="false">Blocked</option>
          </Select>
        ) : null}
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
      </form>
    </Modal>
  );
}

export default function Staff() {
  const { isOwner, user } = useAuth();
  const { data, loading, error, reload } = useApi('/staff');
  const [modal, setModal] = useState(undefined); // undefined closed, null new, object edit

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Staff and trainers"
        subtitle="Everyone who can log in to your gym account"
        actions={
          isOwner ? (
            <Button icon="plus" onClick={() => setModal(null)}>
              Add person
            </Button>
          ) : null
        }
      />
      <Card>
        {error ? (
          <ErrorBlock error={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock />
        ) : !data.items.length ? (
          <EmptyState icon="users" title="No staff yet" />
        ) : (
          <ul className="divide-y divide-gray-100">
            {data.items.map((p) => (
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
                  <div className="font-semibold">{ROLES[p.role]}</div>
                  <div className="text-xs text-muted">{p.role === 'trainer' ? `${p.active_clients} active clients` : `Since ${fmtDate(p.created_at.slice(0, 10), { year: true })}`}</div>
                </div>
                {isOwner ? (
                  <Button variant="secondary" size="sm" icon="edit" onClick={() => setModal(p)}>
                    Edit
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <StaffModal open={modal !== undefined} person={modal} onClose={() => setModal(undefined)} onSaved={reload} />
    </div>
  );
}
