import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useApi, useDebounced } from '../lib/useApi.js';
import { METHODS, addDays, daysBetween, fmtDate, rupee, todayISO } from '../lib/format.js';
import { Avatar, Button, ConfirmDialog, Input, Modal, Select, StatusChip, Textarea, useToast } from './ui.jsx';
import Icon from './Icon.jsx';

const NONE = [];

function usePlans(enabled = true) {
  const { data } = useApi('/plans', undefined, { enabled });
  return data?.items || NONE;
}

function useTrainers(enabled) {
  const { data } = useApi('/staff', undefined, { enabled });
  return useMemo(() => (data?.items || NONE).filter((u) => u.active && u.role === 'trainer'), [data]);
}

/** Plan + first payment fields, shared by Add member, Renew and Convert enquiry. */
function PlanFields({ plans, value, onChange, showStart = true }) {
  const plan = plans.find((p) => String(p.id) === String(value.plan_id));
  const amountDue = plan ? Math.max(0, plan.price - (Number(value.discount) || 0)) : 0;
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });

  // Pre-fill "amount paid" with the full amount whenever plan or discount changes.
  const prev = useRef('');
  useEffect(() => {
    const key = `${value.plan_id}|${value.discount}`;
    if (plan && prev.current !== key) {
      prev.current = key;
      onChange({ ...value, amount: String(amountDue) });
    }
  }, [plan, value, amountDue, onChange]);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Select label="Plan" value={value.plan_id} onChange={set('plan_id')} className="sm:col-span-2">
        <option value="">No plan yet</option>
        {plans.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} · {p.duration_days} days · {rupee(p.price)}
          </option>
        ))}
      </Select>
      {plan ? (
        <>
          {showStart ? <Input label="Start date" type="date" value={value.start_date} onChange={set('start_date')} hint={value.start_date ? `Ends ${fmtDate(addDays(value.start_date, plan.duration_days - 1), { year: true })}` : ''} /> : null}
          <Input label="Discount" type="number" min="0" max={plan.price} prefix="₹" value={value.discount} onChange={set('discount')} />
          <Input label="Amount paid now" type="number" min="0" prefix="₹" value={value.amount} onChange={set('amount')} hint={Number(value.amount) < amountDue ? `${rupee(amountDue - (Number(value.amount) || 0))} will show as pending` : `Total ${rupee(amountDue)}`} />
          <Select label="Paid by" value={value.method} onChange={set('method')}>
            {METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </>
      ) : null}
    </div>
  );
}

const planPayload = (v) => ({
  plan_id: v.plan_id || undefined,
  start_date: v.start_date || undefined,
  discount: v.discount || 0,
  payment: Number(v.amount) > 0 ? { amount: Number(v.amount), method: v.method } : undefined,
});

/* ---------- Add / edit member ---------- */
const BLANK_MEMBER = { name: '', phone: '', gender: '', dob: '', email: '', address: '', emergency_contact: '', trainer_id: '', notes: '', joined_on: '' };
const CURRENT_PLAN = 'current';

export function MemberFormModal({ open, onClose, member, onSaved }) {
  const toast = useToast();
  const editing = Boolean(member);
  const plans = usePlans(open);
  const trainers = useTrainers(open);
  const [form, setForm] = useState(BLANK_MEMBER);
  const [plan, setPlan] = useState({ plan_id: '', start_date: todayISO(), discount: '0', amount: '', method: 'upi' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const hasPlan = member?.membership_id != null;
  const firstPlan = plans.find((p) => String(p.id) === plan.plan_id);
  const firstPlanEnd = firstPlan && plan.start_date ? addDays(plan.start_date, firstPlan.duration_days - 1) : null;
  const membershipEnd = hasPlan && plan.plan_id === CURRENT_PLAN && plan.start_date
    ? addDays(plan.start_date, daysBetween(member.plan_start, member.plan_end))
    : firstPlanEnd;

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(Object.fromEntries(Object.keys(BLANK_MEMBER).map((key) => [key, member?.[key] ?? ''])));
    setPlan({ plan_id: hasPlan ? CURRENT_PLAN : '', start_date: member?.plan_start ?? todayISO(), discount: '0', amount: '', method: 'upi' });
  }, [open, member, hasPlan]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = { ...form, trainer_id: form.trainer_id || null };
      if (editing && (firstPlan || (hasPlan && plan.start_date !== member.plan_start))) {
        body.membership = {
          id: member.membership_id ?? null,
          start_date: plan.start_date,
          ...(firstPlan ? { plan_id: firstPlan.id, discount: plan.discount || 0 } : {}),
        };
      }
      const res = editing
        ? await api.put(`/members/${member.id}`, body)
        : await api.post('/members', { ...body, joined_on: plan.start_date, ...planPayload(plan) });
      toast(editing ? 'Member updated' : `${form.name} added`);
      onSaved?.(res);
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
      title={editing ? 'Edit member' : 'Add new member'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="member-form" loading={saving}>
            {editing ? 'Save changes' : 'Add member'}
          </Button>
        </>
      }
    >
      <form id="member-form" onSubmit={submit} className="flex flex-col gap-6">
        {error ? <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Full name *" value={form.name} onChange={set('name')} required autoComplete="off" />
          <Input label="Mobile number *" value={form.phone} onChange={set('phone')} required inputMode="tel" placeholder="98765 43210" hint="Used for WhatsApp and QR check-in" />
          {editing ? (
            <Input label="Joining date" type="date" value={form.joined_on} onChange={set('joined_on')} />
          ) : (
            <Input
              label="Membership start date"
              type="date"
              required
              value={plan.start_date}
              onChange={(e) => setPlan((current) => ({ ...current, start_date: e.target.value }))}
              hint={firstPlanEnd ? `First plan ends on ${fmtDate(firstPlanEnd, { year: true })}.` : 'Saved as the joining date and used for any plan you add now.'}
            />
          )}
          <Select label="Gender" value={form.gender} onChange={set('gender')}>
            <option value="">Select</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </Select>
          <Input label="Date of birth" type="date" value={form.dob} onChange={set('dob')} />
          <Input label="Email" type="email" value={form.email} onChange={set('email')} />
          <Select label="Trainer" value={form.trainer_id} onChange={set('trainer_id')}>
            <option value="">No trainer</option>
            {trainers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          <Input label="Address" value={form.address} onChange={set('address')} className="sm:col-span-2" />
          <Input label="Emergency contact" value={form.emergency_contact} onChange={set('emergency_contact')} placeholder="Name and number" />
          <Textarea label="Notes" value={form.notes} onChange={set('notes')} rows={2} placeholder="Injuries, goals, batch timing…" className="sm:col-span-2" />
        </div>
        {editing ? (
          <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4">
            <h3 className="mb-3 text-sm font-extrabold">Membership</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Plan" value={plan.plan_id} onChange={(e) => setPlan((current) => ({ ...current, plan_id: e.target.value, discount: '0' }))}>
                {hasPlan ? <option value={CURRENT_PLAN}>{member.plan_name} (current)</option> : <option value="">No plan yet</option>}
                {plans.filter((p) => p.active && p.id !== member.plan_id).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {p.duration_days} days · {rupee(p.price)}</option>
                ))}
              </Select>
              {plan.plan_id ? (
                <Input
                  label="Membership start date"
                  type="date"
                  required
                  value={plan.start_date}
                  onChange={(e) => setPlan((current) => ({ ...current, start_date: e.target.value }))}
                  hint={membershipEnd ? `Ends ${fmtDate(membershipEnd, { year: true })}` : ''}
                />
              ) : null}
              {firstPlan ? (
                <Input label="Discount" type="number" min="0" max={firstPlan.price} prefix="₹" value={plan.discount}
                  onChange={(e) => setPlan((current) => ({ ...current, discount: e.target.value }))}
                  hint={`Plan total ${rupee(Math.max(0, firstPlan.price - (Number(plan.discount) || 0)))}`} />
              ) : null}
            </div>
            {hasPlan ? <p className="mt-3 text-xs text-muted">Recorded payments stay linked to this membership.</p> : null}
          </div>
        ) : (
          <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4">
            <h3 className="mb-3 text-sm font-extrabold">Plan and payment</h3>
            <PlanFields plans={plans} value={plan} onChange={setPlan} showStart={false} />
          </div>
        )}
      </form>
    </Modal>
  );
}

export function DeleteMemberDialog({ member, onClose, onDeleted }) {
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    if (!member || deleting) return;
    setDeleting(true);
    try {
      await api.del(`/members/${member.id}`);
    } catch (error) {
      toast(error.message, 'error');
      setDeleting(false);
      return;
    }
    setDeleting(false);
    toast(`${member.name} deleted`);
    onClose();
    onDeleted(member.id);
  }

  return (
    <ConfirmDialog
      open={Boolean(member)}
      title={member ? `Delete ${member.name}?` : 'Delete member?'}
      text="This permanently deletes the member and their plans, payments, attendance, and message history."
      loading={deleting}
      onConfirm={remove}
      onClose={onClose}
    />
  );
}

/* ---------- Renew / add plan ---------- */
export function RenewModal({ open, onClose, member, nextStart, onSaved }) {
  const toast = useToast();
  const plans = usePlans();
  const [plan, setPlan] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !member) return;
    const current = plans.find((p) => p.id === member.plan_id);
    setError(null);
    setPlan({ plan_id: current ? String(current.id) : '', start_date: nextStart || todayISO(), discount: '0', amount: '', method: 'upi' });
  }, [open, member, nextStart, plans]);

  const submit = async () => {
    if (!plan.plan_id) return setError('Choose a plan.');
    setSaving(true);
    setError(null);
    try {
      const res = await api.post(`/members/${member.id}/memberships`, planPayload(plan));
      toast(`Plan renewed till ${fmtDate(res.membership.end_date, { year: true })}`);
      onSaved?.(res);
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
      title="Renew plan"
      subtitle={member ? `${member.name} · ${member.plan_end ? `current plan ends ${fmtDate(member.plan_end, { year: true })}` : 'no plan yet'}` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving}>
            Renew
          </Button>
        </>
      }
    >
      {error ? <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div> : null}
      <PlanFields plans={plans} value={plan} onChange={setPlan} />
    </Modal>
  );
}

/* ---------- Member search box ---------- */
export function MemberPicker({ value, onChange, autoFocus, locked = false }) {
  const [q, setQ] = useState('');
  const search = useDebounced(q, 250);
  const { data, loading, error, reload } = useApi('/members', { search, limit: 8, sort: 'name' }, { enabled: !value && search.length > 0 });
  const searching = q !== search || loading;
  const items = searching || error ? [] : data?.items || [];

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-gray-300 px-3 py-2.5">
        <Avatar name={value.name} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{value.name}</div>
          <div className="text-xs text-muted">
            {value.phone} · {value.plan_name || 'No plan'}
          </div>
        </div>
        {!locked ? (
          <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
            Change
          </Button>
        ) : null}
      </div>
    );
  }
  return (
    <div className="relative">
      <Input label="Member" placeholder="Type name or mobile number" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={autoFocus} autoComplete="off" />
      {search && (
        <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1 shadow-lg">
          {searching ? <div role="status" className="px-3 py-2 text-sm text-muted">Searching…</div> : null}
          {!searching && error ? (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-red-700">
              <span role="alert">{error.message}</span>
              <Button variant="secondary" size="sm" onClick={reload}>Retry</Button>
            </div>
          ) : null}
          {!searching && !error && !items.length ? <div className="px-3 py-2 text-sm text-muted">No member found</div> : null}
          {items.map((m) => (
            <button key={m.id} type="button" onClick={() => onChange(m)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-gray-50">
              <Avatar name={m.name} className="size-8" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{m.name}</div>
                <div className="text-xs text-muted">{m.phone}</div>
              </div>
              <StatusChip status={m.status} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Record payment ---------- */
export function PaymentModal({ open, onClose, member: fixedMember, onSaved }) {
  const toast = useToast();
  const [member, setMember] = useState(null);
  const [form, setForm] = useState({ amount: '', method: 'upi', paid_on: todayISO(), note: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setMember(fixedMember || null);
    setForm({ amount: fixedMember?.due > 0 ? String(fixedMember.due) : '', method: 'upi', paid_on: todayISO(), note: '' });
  }, [open, fixedMember]);

  useEffect(() => {
    if (member && !fixedMember) setForm((f) => ({ ...f, amount: member.due > 0 ? String(member.due) : f.amount }));
  }, [member, fixedMember]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e?.preventDefault();
    if (!member) return setError('Choose a member.');
    setSaving(true);
    setError(null);
    try {
      const res = await api.post('/payments', { member_id: member.id, ...form, amount: Number(form.amount) });
      toast(`${rupee(res.amount)} received · Receipt ${res.receipt_no}`);
      onSaved?.(res, member);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const dueHint = useMemo(() => (member ? (member.due > 0 ? `${rupee(member.due)} pending` : 'Nothing pending — this will be an advance') : ''), [member]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record payment"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="payment-form" loading={saving} icon="rupee">
            Save payment
          </Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={submit} className="flex flex-col gap-4">
        {error ? <div className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div> : null}
        <MemberPicker value={member} onChange={setMember} autoFocus={!fixedMember} locked={Boolean(fixedMember)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Amount *" type="number" min="1" prefix="₹" value={form.amount} onChange={set('amount')} required hint={dueHint} />
          <Select label="Paid by" value={form.method} onChange={set('method')}>
            {METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
          <Input label="Date" type="date" value={form.paid_on} max={todayISO()} onChange={set('paid_on')} />
          <Input label="Note" value={form.note} onChange={set('note')} placeholder="Optional" />
        </div>
        <p className="flex items-center gap-2 text-xs text-muted">
          <Icon name="info" className="size-4" /> A receipt number is created automatically.
        </p>
      </form>
    </Modal>
  );
}

/* ---------- Convert enquiry ---------- */
export function ConvertEnquiryModal({ open, onClose, enquiry, onSaved }) {
  const toast = useToast();
  const plans = usePlans();
  const [plan, setPlan] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setPlan({ plan_id: '', start_date: todayISO(), discount: '0', amount: '', method: 'upi' });
    }
  }, [open]);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.post(`/enquiries/${enquiry.id}/convert`, planPayload(plan));
      toast(`${enquiry.name} is now a member`);
      onSaved?.(res);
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
      title="Convert to member"
      subtitle={enquiry ? `${enquiry.name} · ${enquiry.phone}` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving} icon="userPlus">
            Make member
          </Button>
        </>
      }
    >
      {error ? <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div> : null}
      <PlanFields plans={plans} value={plan} onChange={setPlan} showStart={false} />
      {!plan.plan_id ? <p className="mt-3 text-sm text-muted">You can also add the plan later from their profile.</p> : null}
    </Modal>
  );
}
