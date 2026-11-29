import { useState } from 'react';
import { addDays, METHODS, rupee } from '../lib/format.js';
import { Button, Input, Modal, Select, useToast } from './ui.jsx';

function FormDialog({ title, subtitle, action, onSave, onClose, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSave(Object.fromEntries(new FormData(event.currentTarget)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={title} subtitle={subtitle} onClose={busy ? undefined : onClose}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" form="platform-form" loading={busy}>{action}</Button></>}>
      <form id="platform-form" className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800 sm:col-span-2">{error}</p> : null}
        {children}
      </form>
    </Modal>
  );
}

export function GymForm({ gym, plans, today, onSave, onClose }) {
  const edit = Boolean(gym);
  const [start, setStart] = useState(today);
  return (
    <FormDialog title={edit ? 'Edit gym' : 'Add a gym'} action={edit ? 'Save details' : 'Create gym'} onSave={onSave} onClose={onClose}
      subtitle={edit ? 'Plan changes apply to future invoices.' : 'Creates the owner’s login, the first monthly invoice and a unique attendance link.'}>
      <Input label="Gym name" name="gym_name" defaultValue={gym?.name} maxLength={120} className="sm:col-span-2" required />
      <Input label="Owner name" name="owner_name" defaultValue={gym?.owner_name} maxLength={120} required />
      <Input label="Owner mobile number" name="phone" type="tel" defaultValue={gym?.owner_phone} required />
      <Input label="Owner login email" name="email" type="email" maxLength={254} defaultValue={gym?.owner_email} required />
      <Input label="City (optional)" name="city" defaultValue={gym?.city} maxLength={80} />
      <Select label="Subscription plan" name="plan_tier" defaultValue={plans[gym?.plan_tier] ? gym.plan_tier : ''} required className={edit ? 'sm:col-span-2' : ''}>
        <option value="" disabled>Choose a plan</option>
        {Object.entries(plans).map(([id, plan]) => <option key={id} value={id}>{plan.name} · {rupee(plan.price)}/month</option>)}
      </Select>
      {!edit ? <>
        <Input label="QR link name (optional)" name="qr_slug" maxLength={64} placeholder="iron-house-gym"
          pattern="[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*" hint="Leave blank to generate a unique link." />
        <Input label="Billing start date" name="period_start" type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
        <Input label="Payment due date (optional)" name="due_on" type="date" min={start} hint="Defaults to the billing start date." />
      </> : null}
    </FormDialog>
  );
}

export function BillingForm({ gym, invoice, plan, today, onSave, onClose }) {
  const earliest = gym.period_end ? addDays(gym.period_end, 1) : '';
  const [start, setStart] = useState(earliest || today);
  return invoice ? (
    <FormDialog title="Record payment" subtitle={`${gym.name} · ${rupee(invoice.amount)}`} action="Mark as paid" onSave={onSave} onClose={onClose}>
      <Input label="Payment date" name="paid_on" type="date" defaultValue={today} max={today} required />
      <Select label="Payment method" name="paid_method" defaultValue="upi" required>
        {METHODS.map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}
      </Select>
      <Input label="Payment reference (optional)" name="reference" maxLength={120} className="sm:col-span-2" />
    </FormDialog>
  ) : (
    <FormDialog title="New billing period" subtitle={`${plan.name} · ${rupee(plan.price)} for one month`} action="Create invoice" onSave={onSave} onClose={onClose}>
      <Input label="Billing start date" name="period_start" type="date" value={start} min={earliest || undefined} onChange={(e) => setStart(e.target.value)} required />
      <Input label="Payment due date (optional)" name="due_on" type="date" min={start} hint="Defaults to the billing start date." />
    </FormDialog>
  );
}

export function CopyButton({ text, label, size = 'sm' }) {
  const toast = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied to clipboard');
    } catch {
      toast('Select the text and copy it manually.', 'error');
    }
  }
  return <Button variant="secondary" icon="copy" size={size} onClick={copy}>{label}</Button>;
}

export function CredentialsDialog({ credentials, loginUrl, onClose }) {
  const { email, password } = credentials;
  const handoff = `GymSaathi gym login\n${loginUrl}\nEmail: ${email}\nTemporary password: ${password}\nSet a new password when you first sign in.`;
  return (
    <Modal open title="Owner login details" subtitle="Copy these details and share them privately. The temporary password appears here once."
      onClose={onClose} footer={<><CopyButton text={handoff} label="Copy login details" size="md" /><Button onClick={onClose}>Done</Button></>}>
      <div className="flex flex-col gap-4">
        <Input label="Login address" value={loginUrl} readOnly />
        <Input label="Login email" value={email} readOnly />
        <Input label="Temporary password" value={password} readOnly inputClassName="font-mono" />
        <p className="text-sm text-muted">The owner chooses a new password on first sign-in.</p>
      </div>
    </Modal>
  );
}
