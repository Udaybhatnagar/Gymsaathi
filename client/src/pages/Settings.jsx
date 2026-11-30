import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useApi } from '../lib/useApi.js';
import { rupee } from '../lib/format.js';
import { Button, Card, Chip, ConfirmDialog, EmptyState, ErrorBlock, IconButton, Input, LoadingBlock, Modal, PageHeader, Select, Tabs, Textarea, cx, useToast } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

const SAMPLE_VARS = {
  name: 'Rahul',
  gym: 'Your Gym',
  gym_phone: '98765 00000',
  plan: 'Monthly',
  start_date: '01 Dec 2026',
  end_date: '30 Dec 2026',
  days_left: '3',
  amount: '1000',
  pay_link: 'https://…/pay/your-gym?amount=1000',
  upi_id: 'yourgym@okaxis',
  receipt_no: 'R-00042',
  method: 'UPI',
  date: '28 Nov 2026',
};
const preview = (t) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => SAMPLE_VARS[k] ?? m);

function Section({ title, text, children, footer }) {
  return (
    <Card>
      <div className="border-b border-gray-200 px-5 py-4">
        <h2 className="font-extrabold">{title}</h2>
        {text ? <p className="mt-0.5 text-sm text-muted">{text}</p> : null}
      </div>
      <div className="px-5 py-5">{children}</div>
      {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 px-5 py-4">{footer}</div> : null}
    </Card>
  );
}

/* ---------- Gym profile ---------- */
function GymTab({ settings, onSaved }) {
  const { can, setGym } = useAuth();
  const canEditProfile = can('edit_gym_details');
  const canEditUpi = can('change_upi_id');
  const toast = useToast();
  const g = settings.gym;
  const [form, setForm] = useState({ name: g.name || '', phone: g.phone || '', email: g.email || '', address: g.address || '', city: g.city || '', upi_id: g.upi_id || '', gstin: g.gstin || '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const origin = window.location.origin;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const { upi_id, ...profile } = form;
      const r = await api.put('/settings/gym', {
        ...(canEditProfile ? profile : {}), ...(canEditUpi ? { upi_id } : {}),
      });
      setGym(r.gym);
      toast('Gym details saved');
      onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Section
        title="Gym details"
        text="Shown on receipts, WhatsApp messages and the payment page."
        footer={canEditProfile || canEditUpi ? <Button onClick={save} loading={saving}>Save details</Button> : null}
      >
        {error ? <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div> : null}
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <Input disabled={!canEditProfile} label="Gym name" value={form.name} onChange={set('name')} />
          <Input disabled={!canEditProfile} label="Gym phone" value={form.phone} onChange={set('phone')} inputMode="tel" />
          <Input disabled={!canEditProfile} label="Email" type="email" value={form.email} onChange={set('email')} />
          <Input disabled={!canEditProfile} label="City" value={form.city} onChange={set('city')} />
          <Input disabled={!canEditProfile} label="Address" value={form.address} onChange={set('address')} className="sm:col-span-2" />
          <Input disabled={!canEditUpi} label="UPI ID for payments" value={form.upi_id} onChange={set('upi_id')} placeholder="yourgym@okhdfcbank" hint="Members pay to this UPI ID from the payment link in reminders" />
          <Input disabled={!canEditProfile} label="GSTIN (optional)" value={form.gstin} onChange={set('gstin')} placeholder="09ABCDE1234F1Z5" hint="Printed on receipts" />
        </fieldset>
      </Section>
      <Section title="Your public links" text="Share these with members. No login needed.">
        <ul className="flex flex-col gap-3 text-sm">
          {[
            ['Payment page', `${origin}/pay/${g.slug}`, 'Opens any UPI app to pay your gym'],
            ['QR check-in page', `${origin}/checkin/${g.slug}`, 'Members enter their number to check in'],
          ].map(([label, url, help]) => (
            <li key={label} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 px-4 py-3">
              <div className="min-w-0">
                <div className="font-semibold">{label}</div>
                <div className="truncate font-mono text-xs text-gray-600">{url}</div>
                <div className="text-xs text-muted">{help}</div>
              </div>
              <div className="flex gap-1">
                <IconButton icon="copy" label={`Copy ${label}`} onClick={() => navigator.clipboard?.writeText(url).then(() => toast('Link copied'))} />
                <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label}`} className="inline-flex size-10 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100">
                  <Icon name="external" />
                </a>
              </div>
            </li>
          ))}
        </ul>
        {!g.upi_id ? <p className="mt-3 text-sm font-semibold text-amber-700">Add your UPI ID above so the payment page works.</p> : null}
      </Section>
    </div>
  );
}

/* ---------- Plans ---------- */
function PlanModal({ open, plan, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (open) {
      setError(null);
      setForm(plan ? { name: plan.name, duration_days: String(plan.duration_days), price: String(plan.price), description: plan.description || '' } : { name: '', duration_days: '30', price: '', description: '' });
    }
  }, [open, plan]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = { ...form, active: true };
      if (plan) await api.put(`/plans/${plan.id}`, body);
      else await api.post('/plans', body);
      toast('Plan saved');
      onSaved();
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
      title={plan ? 'Edit plan' : 'New plan'}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="plan-form" loading={saving}>
            Save plan
          </Button>
        </>
      }
    >
      <form id="plan-form" onSubmit={submit} className="flex flex-col gap-4">
        {error ? <div className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div> : null}
        <Input label="Plan name" value={form.name || ''} onChange={set('name')} required placeholder="e.g. Monthly + Cardio" />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Duration (days)" type="number" min="1" value={form.duration_days || ''} onChange={set('duration_days')} required hint="30 = 1 month, 90 = 3 months" />
          <Input label="Price" type="number" min="0" prefix="₹" value={form.price || ''} onChange={set('price')} required />
        </div>
        <Input label="Description (optional)" value={form.description || ''} onChange={set('description')} />
        {plan ? <p className="text-xs text-muted">Changing the price affects only new renewals. Old plans keep their price.</p> : null}
      </form>
    </Modal>
  );
}

function PlansTab() {
  const { can } = useAuth();
  const canManagePlans = can('manage_plans');
  const toast = useToast();
  const { data, loading, error, reload } = useApi('/plans', { all: 1 });
  const [modal, setModal] = useState(undefined);
  const [archive, setArchive] = useState(null);

  const doArchive = async () => {
    try {
      await api.del(`/plans/${archive.id}`);
      toast('Plan archived');
      setArchive(null);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const restore = async (p) => {
    await api.put(`/plans/${p.id}`, { ...p, active: true });
    toast('Plan restored');
    reload();
  };

  if (error) return <ErrorBlock error={error} onRetry={reload} />;
  if (loading && !data) return <LoadingBlock />;
  return (
    <Section title="Membership plans" text="The plans members can buy. Archived plans stay in history." footer={canManagePlans ? <Button icon="plus" onClick={() => setModal(null)}>New plan</Button> : null}>
      {data.items.length ? (
        <ul className="-my-2 divide-y divide-gray-100">
          {data.items.map((p) => (
            <li key={p.id} className={cx('flex flex-wrap items-center gap-4 py-3', !p.active && 'opacity-60')}>
              <div className="min-w-0 flex-[1_1_200px]">
                <div className="flex items-center gap-2 font-bold">
                  {p.name} {!p.active ? <Chip className="bg-gray-100 text-gray-700">Archived</Chip> : null}
                </div>
                <div className="text-[13px] text-muted">
                  {p.duration_days} days · sold {p.times_sold} times{p.description ? ` · ${p.description}` : ''}
                </div>
              </div>
              <div className="text-lg font-extrabold">{rupee(p.price)}</div>
              {canManagePlans ? (
                <div className="flex gap-1">
                  {p.active ? (
                    <>
                      <IconButton icon="edit" label={`Edit ${p.name}`} onClick={() => setModal(p)} />
                      <IconButton icon="trash" label={`Archive ${p.name}`} onClick={() => setArchive(p)} />
                    </>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => restore(p)}>
                      Restore
                    </Button>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="calendar" title="No plans yet" />
      )}
      <PlanModal open={modal !== undefined} plan={modal} onClose={() => setModal(undefined)} onSaved={reload} />
      <ConfirmDialog open={Boolean(archive)} title={`Archive ${archive?.name}?`} text="It will no longer be offered for new members or renewals. Existing members keep their plan." confirmLabel="Archive" onConfirm={doArchive} onClose={() => setArchive(null)} />
    </Section>
  );
}

/* ---------- Message texts ---------- */
function MessagesTab({ settings, onSaved }) {
  const { isOwner } = useAuth();
  const toast = useToast();
  const [texts, setTexts] = useState(settings.templates);
  const [saving, setSaving] = useState(false);
  const kinds = Object.entries(settings.kinds).filter(([k]) => k !== 'custom');

  const save = async () => {
    setSaving(true);
    try {
      const r = await api.put('/settings/templates', { templates: texts });
      setTexts(r.templates);
      toast('Messages saved');
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section
      title="WhatsApp message texts"
      text="Words in {curly brackets} are filled in for each member. Write in English, Hindi or Hinglish."
      footer={isOwner ? <Button onClick={save} loading={saving}>Save messages</Button> : null}
    >
      <div className="mb-5 flex flex-wrap gap-1.5">
        {settings.variables.map((v) => (
          <code key={v} className="rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-800">{`{${v}}`}</code>
        ))}
      </div>
      <div className="flex flex-col gap-6">
        {kinds.map(([kind, meta]) => (
          <div key={kind} className="grid gap-3 lg:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold">
                  {meta.label}{' '}
                  <span className={cx('ml-1 text-xs font-medium', meta.category === 'utility' ? 'text-emerald-700' : 'text-amber-700')}>
                    {meta.category === 'utility' ? 'utility' : 'marketing'}
                  </span>
                </span>
                {isOwner && texts[kind] !== settings.defaultTemplates[kind] ? (
                  <button type="button" className="text-xs font-semibold text-brand-700 hover:underline" onClick={() => setTexts({ ...texts, [kind]: settings.defaultTemplates[kind] })}>
                    Reset
                  </button>
                ) : null}
              </div>
              <Textarea aria-label={`${meta.label} message`} rows={4} value={texts[kind] || ''} disabled={!isOwner} onChange={(e) => setTexts({ ...texts, [kind]: e.target.value })} />
            </div>
            <div className="rounded-2xl bg-[#E7F7EE] p-3">
              <div className="mb-1 text-xs font-semibold text-emerald-900">Preview</div>
              <div className="rounded-xl rounded-tl-sm bg-white px-3 py-2 text-sm whitespace-pre-line text-gray-800 shadow-sm">{preview(texts[kind]) || '—'}</div>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ---------- WhatsApp connection ---------- */
function WhatsAppTab({ settings, onSaved }) {
  const { isOwner, setGym } = useAuth();
  const toast = useToast();
  const g = settings.gym;
  const [mode, setMode] = useState(g.whatsapp_mode);
  const [phoneId, setPhoneId] = useState(g.wa_phone_number_id || '');
  const [token, setToken] = useState('');
  const [tpl, setTpl] = useState(() => Object.fromEntries(Object.entries(settings.waTemplates).map(([k, v]) => [k, { ...v, params: v.params.join(', ') }])));
  const [testPhone, setTestPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const r = await api.put('/settings/whatsapp', { whatsapp_mode: mode, wa_phone_number_id: phoneId, wa_access_token: token, wa_templates: tpl });
      setGym(r.gym);
      setToken('');
      toast(mode === 'api' ? 'Automatic WhatsApp is on' : 'Using free one-tap WhatsApp');
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      await api.post('/settings/whatsapp/test', { phone: testPhone });
      toast('Test message sent. Check WhatsApp on that number.');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setTesting(false);
    }
  };

  const options = [
    { value: 'link', title: 'Free one-tap (recommended to start)', text: 'WhatsApp opens on your phone with the message typed in. You press send. Costs nothing.' },
    { value: 'api', title: 'Automatic (WhatsApp Business API)', text: 'Messages go out by themselves from your business number. Meta charges a small fee per message.' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Section title="How messages are sent" footer={isOwner ? <Button onClick={save} loading={saving}>Save WhatsApp settings</Button> : null}>
        <fieldset disabled={!isOwner} className="grid gap-3 md:grid-cols-2">
          <legend className="sr-only">Sending mode</legend>
          {options.map((o) => (
            <label key={o.value} className={cx('flex cursor-pointer gap-3 rounded-2xl border p-4', mode === o.value ? 'border-brand-500 bg-brand-50/60 ring-2 ring-brand-100' : 'border-gray-200 hover:bg-gray-50')}>
              <input type="radio" name="wa-mode" value={o.value} checked={mode === o.value} onChange={() => setMode(o.value)} className="mt-1 size-4 accent-brand-600" />
              <span>
                <span className="block font-bold">{o.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{o.text}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {mode === 'api' ? (
          <div className="mt-6 flex flex-col gap-5">
            <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <p className="font-semibold">You need a WhatsApp Business API number from Meta.</p>
              <p className="mt-1">
                In Meta Business Suite → WhatsApp Manager, add your number, create message templates and get them approved. Then copy the Phone number ID and a permanent access token here. Use “utility” templates for reminders and receipts — they cost much less than marketing.
              </p>
            </div>
            <fieldset disabled={!isOwner} className="grid gap-4 sm:grid-cols-2">
              <Input label="Phone number ID" value={phoneId} onChange={(e) => setPhoneId(e.target.value)} placeholder="1234567890" />
              <Input
                label="Access token"
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={g.wa_connected ? 'Saved — type to replace' : 'Paste token'}
                autoComplete="off"
              />
            </fieldset>
            <div>
              <h3 className="text-sm font-extrabold">Approved template for each message</h3>
              <p className="mt-0.5 text-sm text-muted">Enter the template name exactly as in Meta, and the order of its {'{{1}}, {{2}}'} variables.</p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[620px] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th className="py-2 pr-2 font-semibold">Message</th>
                      <th className="px-2 py-2 font-semibold">Template name</th>
                      <th className="px-2 py-2 font-semibold">Language</th>
                      <th className="py-2 pl-2 font-semibold">Variables in order</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.keys(tpl).map((kind) => (
                      <tr key={kind} className="border-t border-gray-100">
                        <td className="py-2 pr-2 font-semibold">{settings.kinds[kind]?.label}</td>
                        <td className="px-2 py-2">
                          <input aria-label={`${kind} template name`} disabled={!isOwner} value={tpl[kind].name} onChange={(e) => setTpl({ ...tpl, [kind]: { ...tpl[kind], name: e.target.value } })} className="h-9 w-full rounded-lg border border-gray-300 px-2 text-sm" placeholder="e.g. renewal_reminder" />
                        </td>
                        <td className="px-2 py-2">
                          <input aria-label={`${kind} language`} disabled={!isOwner} value={tpl[kind].language} onChange={(e) => setTpl({ ...tpl, [kind]: { ...tpl[kind], language: e.target.value } })} className="h-9 w-20 rounded-lg border border-gray-300 px-2 text-sm" />
                        </td>
                        <td className="py-2 pl-2">
                          <input aria-label={`${kind} variables`} disabled={!isOwner} value={tpl[kind].params} onChange={(e) => setTpl({ ...tpl, [kind]: { ...tpl[kind], params: e.target.value } })} className="h-9 w-full rounded-lg border border-gray-300 px-2 font-mono text-xs" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}
      </Section>

      {g.wa_connected && isOwner ? (
        <Section title="Test the connection" text="Sends Meta’s sample “hello_world” template to a number you choose.">
          <div className="flex flex-wrap items-end gap-3">
            <Input label="Mobile number" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} inputMode="tel" className="w-60" />
            <Button variant="secondary" icon="send" onClick={test} loading={testing} disabled={!testPhone}>
              Send test
            </Button>
          </div>
        </Section>
      ) : null}
    </div>
  );
}

/* ---------- Account ---------- */
function AccountTab() {
  const { user, logout, changePassword } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [saving, setSaving] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await changePassword(form);
      toast('Password changed');
      setForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="flex flex-col gap-5">
      <Section title="Your account" text={`${user.name} · ${user.email}`}>
        <form onSubmit={save} className="flex flex-wrap items-end gap-3">
          <Input label="Current password" type="password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} required autoComplete="current-password" className="w-60" />
          <Input label="New password" type="password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} required minLength={8} autoComplete="new-password" className="w-60" />
          <Button type="submit" variant="secondary" loading={saving}>
            Change password
          </Button>
        </form>
      </Section>
      <div>
        <Button variant="ghost" icon="logout" className="text-red-700 hover:bg-red-50" onClick={logout}>
          Log out
        </Button>
      </div>
    </div>
  );
}

export default function Settings() {
  const [tab, setTab] = useState('gym');
  const { data, loading, error, reload } = useApi('/settings');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" subtitle="Your gym, plans and WhatsApp messages" />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'gym', label: 'Gym profile' },
          { value: 'plans', label: 'Plans' },
          { value: 'messages', label: 'Message texts' },
          { value: 'whatsapp', label: 'WhatsApp' },
          { value: 'account', label: 'My account' },
        ]}
      />
      {error ? (
        <ErrorBlock error={error} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock />
      ) : (
        <>
          {tab === 'gym' && <GymTab settings={data} onSaved={reload} />}
          {tab === 'plans' && <PlansTab />}
          {tab === 'messages' && <MessagesTab settings={data} onSaved={reload} />}
          {tab === 'whatsapp' && <WhatsAppTab settings={data} onSaved={reload} />}
          {tab === 'account' && <AccountTab />}
        </>
      )}
    </div>
  );
}
