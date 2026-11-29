import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { useApi, useDebounced } from '../lib/useApi.js';
import { useDesktopWorkspace } from '../lib/useDesktopWorkspace.js';
import { useWhatsApp } from '../lib/whatsapp.jsx';
import { endsLabel, fmtDate, rupee } from '../lib/format.js';
import { Avatar, Button, Card, Chip, EmptyState, ErrorBlock, FilterPills, IconButton, LoadingBlock, PageHeader, Pagination, SearchInput, Select, StatusChip, cx } from '../components/ui.jsx';
import { DeleteMemberDialog, MemberFormModal } from '../components/MemberModals.jsx';

const KIND_FOR_STATUS = { expiring: 'reminder', expired: 'winback', no_plan: 'winback', due: 'due' };
const KIND_LABEL = { reminder: 'Send renewal reminder', winback: 'Invite back', due: 'Ask for pending fee' };

function MemberCards({ items, selected, allOnPage, onToggle, onToggleAll, onEdit, onDelete }) {
  return (
    <>
      <label className="flex min-h-11 items-center gap-3 border-b border-gray-100 px-4 text-sm font-semibold text-muted">
        <input type="checkbox" checked={allOnPage} onChange={onToggleAll} className="size-4 accent-brand-600" />
        Select this page
      </label>
      <ul className="divide-y divide-gray-100">
        {items.map((member) => (
          <li key={member.id} className={cx('px-4 py-3', selected.has(member.id) && 'bg-brand-50/50')}>
            <div className="flex items-center gap-3">
              <label className="-ml-2 grid size-9 shrink-0 place-items-center">
                <input type="checkbox" aria-label={`Select ${member.name}`} checked={selected.has(member.id)} onChange={() => onToggle(member.id)} className="size-4 accent-brand-600" />
              </label>
              <Link to={`/app/members/${member.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5">
                <Avatar name={member.name} className="size-8" />
                <span className="min-w-0"><span className="block wrap-anywhere text-sm font-extrabold">{member.name}</span><span className="text-xs text-muted">{member.phone}</span></span>
              </Link>
              <StatusChip status={member.status} />
            </div>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-gray-700">{member.plan_name || 'No plan'}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {member.plan_end ? `Ends ${fmtDate(member.plan_end)}` : `Joined ${fmtDate(member.joined_on)}`}
                  {member.due > 0 ? <span className="ml-2 font-bold text-brand-700">{rupee(member.due)} due</span> : null}
                </p>
              </div>
              <div className="ml-auto flex items-center gap-1">
                <Button icon="edit" variant="secondary" size="sm" className="h-11" aria-label={`Edit ${member.name}`} onClick={() => onEdit(member)}>Edit</Button>
                {onDelete ? <IconButton icon="trash" label={`Delete ${member.name}`} className="size-11 text-red-700" onClick={() => onDelete(member)} /> : null}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function Members() {
  const { isOwner } = useAuth();
  const desktop = useDesktopWorkspace();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || 'all';
  const [q, setQ] = useState(params.get('search') || '');
  const [sort, setSort] = useState(status === 'all' ? 'recent' : 'ending');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(() => new Set());
  const [addOpen, setAddOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [deleteMember, setDeleteMember] = useState(null);
  const search = useDebounced(q);
  const navigate = useNavigate();
  const wa = useWhatsApp();

  const { data, loading, error, reload } = useApi('/members', { status, search, sort, page, limit: 25 });
  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [status, search, sort]);

  const setStatus = (s) => {
    const next = new URLSearchParams(params);
    if (s === 'all') next.delete('status');
    else next.set('status', s);
    setParams(next, { replace: true });
    setSort(s === 'all' ? 'recent' : s === 'due' ? 'due' : 'ending');
  };

  const items = data?.items || [];
  const allOnPage = items.length > 0 && items.every((m) => selected.has(m.id));
  const toggle = (id) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const toggleAll = () =>
    setSelected((s) => {
      const n = new Set(s);
      if (allOnPage) items.forEach((m) => n.delete(m.id));
      else items.forEach((m) => n.add(m.id));
      return n;
    });

  const c = data?.counts;
  const bulkKind = KIND_FOR_STATUS[status] || 'reminder';

  function afterDelete(id) {
    setSelected((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
    if (page > 1 && items.length === 1 && items[0].id === id) setPage(page - 1);
    else reload();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Members"
        subtitle={c ? `${c.active} active · ${c.expiring} expiring this week · ${c.expired} expired` : 'Everyone who trains at your gym'}
        actions={
          <Button icon="plus" onClick={() => setAddOpen(true)}>
            New member
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-gray-200 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterPills
              label="Filter members"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'all', label: 'All', count: c?.all },
                { value: 'active', label: 'Active', count: c?.active },
                { value: 'expiring', label: 'Expiring', count: c?.expiring },
                { value: 'expired', label: 'Expired', count: c?.expired },
                { value: 'due', label: 'Fee pending', count: c?.due },
                { value: 'no_plan', label: 'No plan', count: c?.no_plan },
              ]}
            />
            <div className="flex w-full gap-2 sm:w-auto">
              <SearchInput value={q} onChange={setQ} placeholder={desktop ? 'Name or phone' : 'Search'} className="min-w-0 flex-1 sm:w-56" label="Search members" />
              <Select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} className="w-29 shrink-0 sm:w-40">
                <option value="recent">{desktop ? 'Newest first' : 'Newest'}</option>
                <option value="name">Name A–Z</option>
                <option value="ending">{desktop ? 'Ending soonest' : 'Ends soon'}</option>
                <option value="due">{desktop ? 'Most pending' : 'Most due'}</option>
              </Select>
            </div>
          </div>
          {selected.size ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-brand-50 px-4 py-2.5">
              <span className="text-sm font-semibold text-brand-900">{selected.size} selected</span>
              <Button size="sm" variant="whatsapp" icon="message" loading={wa.busy} onClick={() => wa.send(bulkKind, { member_ids: [...selected] })}>
                {KIND_LABEL[bulkKind]}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => wa.send('dropout', { member_ids: [...selected] })}>
                Send “We miss you”
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                Clear
              </Button>
            </div>
          ) : null}
        </div>

        {error ? (
          <ErrorBlock error={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock />
        ) : !items.length ? (
          <EmptyState
            icon="users"
            title={search ? 'No member matches your search' : status === 'all' ? 'No members yet' : 'No members in this list'}
            text={status === 'all' && !search ? 'Add your first member to start tracking fees and attendance.' : 'Try another filter.'}
            action={status === 'all' && !search ? <Button icon="plus" onClick={() => setAddOpen(true)}>Add member</Button> : null}
          />
        ) : !desktop ? (
          <MemberCards items={items} selected={selected} allOnPage={allOnPage} onToggle={toggle} onToggleAll={toggleAll}
            onEdit={setEditingMember} onDelete={isOwner ? setDeleteMember : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="bg-gray-50 text-left text-xs text-muted">
                  <th className="w-10 py-3 pl-5">
                    <input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={toggleAll} className="size-4 accent-brand-600" />
                  </th>
                  <th className="px-2 py-3 font-semibold">Member</th>
                  <th className="px-2 py-3 font-semibold">Plan</th>
                  <th className="px-2 py-3 font-semibold">Ends on</th>
                  <th className="px-2 py-3 font-semibold">Last visit</th>
                  <th className="px-2 py-3 font-semibold">Pending</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th scope="col" className="sticky right-0 bg-gray-50 px-3 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((m) => (
                  <tr key={m.id} className={cx('cursor-pointer border-t border-gray-100 hover:bg-gray-50/70', selected.has(m.id) && 'bg-brand-50/50')} onClick={() => navigate(`/app/members/${m.id}`)}>
                    <td className="py-3 pl-5" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`Select ${m.name}`} checked={selected.has(m.id)} onChange={() => toggle(m.id)} className="size-4 accent-brand-600" />
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.name} />
                        <div className="min-w-0">
                          <Link to={`/app/members/${m.id}`} onClick={(e) => e.stopPropagation()} className="font-bold hover:text-brand-700">
                            {m.name}
                          </Link>
                          <div className="text-xs text-gray-500">
                            {m.phone}
                            {m.trainer_name ? ` · ${m.trainer_name}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-3 text-gray-700">
                      {m.plan_name || '—'}
                      <div className="text-xs text-muted">
                        {m.plan_start ? `Starts ${fmtDate(m.plan_start)}` : `Joined ${fmtDate(m.joined_on)}`}
                      </div>
                    </td>
                    <td className="px-2 py-3">
                      <div className="text-gray-800">{fmtDate(m.plan_end)}</div>
                      {m.plan_end ? <div className={cx('text-xs', m.status === 'active' ? 'text-gray-500' : m.status === 'expiring' ? 'text-amber-700' : 'text-red-700')}>{endsLabel(m.plan_end)}</div> : null}
                    </td>
                    <td className="px-2 py-3 text-gray-700">{m.last_visit ? fmtDate(m.last_visit) : 'Never'}</td>
                    <td className="px-2 py-3">{m.due > 0 ? <Chip className="bg-brand-100 text-brand-800">{rupee(m.due)}</Chip> : <span className="text-gray-400">—</span>}</td>
                    <td className="px-5 py-3">
                      <StatusChip status={m.status} />
                    </td>
                    <td className={cx('sticky right-0 border-l border-gray-100 px-3 py-2', selected.has(m.id) ? 'bg-brand-50' : 'bg-white')} onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        <Button icon="edit" size="sm" variant="secondary" aria-label={`Edit ${m.name}`} onClick={() => setEditingMember(m)}>
                          Edit
                        </Button>
                        {isOwner ? <IconButton icon="trash" label={`Delete ${m.name}`} className="text-red-700 hover:bg-red-50 hover:text-red-800" onClick={() => setDeleteMember(m)} /> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data ? <Pagination page={page} limit={data.limit} total={data.total} onChange={setPage} /> : null}
      </Card>

      <MemberFormModal
        open={addOpen || Boolean(editingMember)}
        member={editingMember}
        onClose={() => { setAddOpen(false); setEditingMember(null); }}
        onSaved={(r) => editingMember ? reload() : navigate(`/app/members/${r.id}`)}
      />
      {isOwner ? <DeleteMemberDialog member={deleteMember} onClose={() => setDeleteMember(null)} onDeleted={afterDelete} /> : null}
      {wa.element}
    </div>
  );
}
