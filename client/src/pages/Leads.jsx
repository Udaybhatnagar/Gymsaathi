import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useApi, useDebounced } from '../lib/useApi.js';
import { useWhatsApp } from '../lib/whatsapp.jsx';
import { ENQUIRY_STATUS, SOURCES, addDays, fmtDate, sourceLabel, todayISO } from '../lib/format.js';
import { Button, Card, Chip, ConfirmDialog, EmptyState, ErrorBlock, FilterPills, IconButton, Input, LoadingBlock, Modal, PageHeader, SearchInput, Select, Textarea, cx, useToast } from '../components/ui.jsx';
import { ConvertEnquiryModal } from '../components/MemberModals.jsx';
import Icon from '../components/Icon.jsx';

function LeadModal({ open, onClose, lead, onSaved }) {
  const toast = useToast();
  const blank = { name: '', phone: '', source: 'walk_in', interested_in: '', status: 'new', next_follow_up: addDays(todayISO(), 1), notes: '' };
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(lead ? { ...blank, ...Object.fromEntries(Object.entries(lead).map(([k, v]) => [k, v ?? ''])) } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = lead ? await api.put(`/enquiries/${lead.id}`, form) : await api.post('/enquiries', form);
      toast(lead ? 'Enquiry updated' : 'Enquiry added');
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
      title={lead ? 'Edit enquiry' : 'New enquiry'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="lead-form" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form id="lead-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error ? <div className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800 sm:col-span-2">{error}</div> : null}
        <Input label="Name *" value={form.name} onChange={set('name')} required />
        <Input label="Mobile number *" value={form.phone} onChange={set('phone')} required inputMode="tel" />
        <Select label="How did they find you?" value={form.source} onChange={set('source')}>
          {SOURCES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        <Input label="Interested in" value={form.interested_in} onChange={set('interested_in')} placeholder="Weight loss, Zumba, PT…" />
        <Select label="Status" value={form.status} onChange={set('status')}>
          {Object.entries(ENQUIRY_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
        <Input label="Next follow-up" type="date" value={form.next_follow_up} onChange={set('next_follow_up')} />
        <Textarea label="Notes" value={form.notes} onChange={set('notes')} rows={2} className="sm:col-span-2" placeholder="Budget, preferred timing, questions they asked…" />
      </form>
    </Modal>
  );
}

export default function Leads() {
  const { gym, isOwner, can } = useAuth();
  const canManage = can('manage_leads');
  const toast = useToast();
  const navigate = useNavigate();
  const wa = useWhatsApp();
  const [status, setStatus] = useState('open');
  const [q, setQ] = useState('');
  const search = useDebounced(q);
  const [modal, setModal] = useState(null); // { type: 'edit'|'convert'|'delete'|'new', lead }
  const { data, loading, error, reload } = useApi('/enquiries', { status, search });
  const c = data?.counts;
  const today = todayISO();

  const quickStatus = async (lead, next) => {
    try {
      await api.patch(`/enquiries/${lead.id}/status`, { status: next, next_follow_up: next === 'follow_up' ? addDays(today, 2) : undefined });
      toast(`Marked as ${ENQUIRY_STATUS[next].label}`);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const snooze = async (lead, days) => {
    try {
      await api.patch(`/enquiries/${lead.id}/status`, { status: 'follow_up', next_follow_up: addDays(today, days) });
      toast(`Follow-up moved to ${fmtDate(addDays(today, days))}`);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const remove = async () => {
    try {
      await api.del(`/enquiries/${modal.lead.id}`);
      toast('Enquiry deleted');
      setModal(null);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Leads"
        subtitle={c ? `${c.open} open enquiries · ${c.due} to call today · ${c.joined} joined` : 'People who asked about your gym'}
        actions={canManage ? (
          <Button icon="plus" onClick={() => setModal({ type: 'new' })}>
            New enquiry
          </Button>
        ) : null}
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <FilterPills
            label="Filter enquiries"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'due', label: 'Call today', count: c?.due },
              { value: 'open', label: 'All open', count: c?.open },
              { value: 'new', label: 'New', count: c?.new },
              { value: 'follow_up', label: 'Follow-up', count: c?.follow_up },
              { value: 'joined', label: 'Joined', count: c?.joined },
              { value: 'lost', label: 'Lost', count: c?.lost },
            ]}
          />
          <SearchInput value={q} onChange={setQ} placeholder="Name or phone" className="w-full sm:w-56" label="Search enquiries" />
        </div>

        {error ? (
          <ErrorBlock error={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock />
        ) : !data.items.length ? (
          <EmptyState
            icon="target"
            title={status === 'due' ? 'No calls due today' : 'No enquiries here'}
            text="Log every walk-in, call and Instagram message so nobody interested is forgotten."
            action={canManage ? <Button icon="plus" onClick={() => setModal({ type: 'new' })}>Add enquiry</Button> : null}
          />
        ) : (
          <ul className="divide-y divide-gray-100">
            {data.items.map((l) => {
              const st = ENQUIRY_STATUS[l.status];
              const open = l.status === 'new' || l.status === 'follow_up';
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
                  <div className="min-w-0 flex-[1_1_240px]">
                    <div className="flex flex-wrap items-center gap-2">
                      {canManage ? (
                        <button type="button" className="font-bold hover:text-brand-700" onClick={() => setModal({ type: 'edit', lead: l })}>
                          {l.name}
                        </button>
                      ) : <span className="font-bold">{l.name}</span>}
                      <Chip className={st.className}>{st.label}</Chip>
                      {l.overdue ? <Chip className="bg-red-100 text-red-800">{l.next_follow_up < today ? 'Overdue' : 'Call today'}</Chip> : null}
                    </div>
                    <div className="mt-0.5 text-[13px] text-muted">
                      {l.phone} · {sourceLabel(l.source)}
                      {l.interested_in ? ` · ${l.interested_in}` : ''} · added {fmtDate(l.created_at.slice(0, 10))}
                    </div>
                    {l.notes ? <p className="mt-1 line-clamp-1 text-[13px] text-gray-700">{l.notes}</p> : null}
                  </div>
                  <div className={cx('w-32 text-[13px]', l.overdue ? 'font-semibold text-red-700' : 'text-gray-600')}>
                    {open && l.next_follow_up ? `Follow up ${fmtDate(l.next_follow_up)}` : l.status === 'joined' && l.member_id ? <Link to={`/app/members/${l.member_id}`} className="font-semibold text-brand-700 hover:underline">View member</Link> : ''}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!gym?.is_demo ? (
                      <a href={`tel:+91${l.phone}`} aria-label={`Call ${l.name}`} title="Call" className="inline-flex size-10 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100">
                        <Icon name="phone" className="size-5" />
                      </a>
                    ) : null}
                    {canManage ? <IconButton icon="message" label={`WhatsApp ${l.name}`} onClick={() => wa.send('followup', { enquiry_id: l.id })} /> : null}
                    {canManage && open ? (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => snooze(l, 2)}>
                          +2 days
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => quickStatus(l, 'lost')}>
                          Lost
                        </Button>
                        {can('manage_members') ? (
                          <Button size="sm" icon="userPlus" onClick={() => setModal({ type: 'convert', lead: l })}>
                            Joined
                          </Button>
                        ) : null}
                      </>
                    ) : canManage && l.status === 'lost' ? (
                      <Button size="sm" variant="secondary" onClick={() => quickStatus(l, 'follow_up')}>
                        Reopen
                      </Button>
                    ) : null}
                    {isOwner ? <IconButton icon="trash" label="Delete enquiry" className="hover:text-red-700" onClick={() => setModal({ type: 'delete', lead: l })} /> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <LeadModal open={modal?.type === 'new' || modal?.type === 'edit'} lead={modal?.type === 'edit' ? modal.lead : null} onClose={() => setModal(null)} onSaved={reload} />
      <ConvertEnquiryModal
        open={modal?.type === 'convert'}
        enquiry={modal?.lead}
        onClose={() => setModal(null)}
        onSaved={(r) => {
          reload();
          navigate(`/app/members/${r.member_id}`);
        }}
      />
      <ConfirmDialog open={modal?.type === 'delete'} title="Delete this enquiry?" text={`${modal?.lead?.name || ''} will be removed from your leads.`} onConfirm={remove} onClose={() => setModal(null)} />
      {wa.element}
    </div>
  );
}
