import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { ROLES, initials } from '../lib/format.js';
import { LoadingBlock, Modal, cx } from './ui.jsx';
import { useDesktopWorkspace } from '../lib/useDesktopWorkspace.js';
import Icon from './Icon.jsx';
import { BrandMark, Logo } from './Brand.jsx';

const NAV = [
  { to: '/app', label: 'Overview', icon: 'home', end: true },
  { to: '/app/members', label: 'Members', icon: 'users' },
  { to: '/app/payments', label: 'Payments', icon: 'wallet' },
  { to: '/app/attendance', label: 'Attendance', icon: 'checkSquare' },
  { to: '/app/leads', label: 'Leads', icon: 'target' },
  { to: '/app/staff', label: 'Staff', icon: 'shield' },
  { to: '/app/reports', label: 'Reports', icon: 'bars' },
  { to: '/app/settings', label: 'Settings', icon: 'settings' },
];

const SIDEBAR_KEY = 'gs_sidebar_compact';

function WorkspaceNav({ compact = false, onNavigate, items = NAV }) {
  return (
    <nav aria-label="Workspace" className="flex flex-col gap-1">
      {items.map(({ to, label, icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          title={compact ? label : undefined}
          className={({ isActive }) => cx(
            'flex min-h-11 items-center rounded-xl text-sm font-semibold transition-colors',
            compact ? 'justify-center' : 'gap-3 px-3',
            isActive ? 'bg-signal text-ink' : 'text-slate-300 hover:bg-white/10 hover:text-white',
          )}
        >
          <Icon name={icon} className="size-[18px] shrink-0" />
          <span className={compact ? 'sr-only' : undefined}>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

function PhoneNav({ open, onOpen, onClose, moreActive, items }) {
  return (
    <>
      <nav aria-label="Quick navigation" className="workspace-phone-nav no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-gray-200 bg-white px-1 pt-1 lg:hidden">
        {NAV.slice(0, 4).map(({ to, label, icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => cx(
            'mx-0.5 flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-bold',
            isActive ? 'bg-brand-50 text-brand-700' : 'text-muted',
          )}>
            <Icon name={icon} className="size-5" />
            {label}
          </NavLink>
        ))}
        <button type="button" aria-expanded={open} aria-haspopup="dialog" onClick={onOpen}
          className={cx('mx-0.5 flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-bold', moreActive ? 'bg-brand-50 text-brand-700' : 'text-muted')}>
          <Icon name="menu" className="size-5" />
          More
        </button>
      </nav>
      <Modal open={open} onClose={onClose} title="More tools" size="sm">
        <div className="rounded-xl bg-ink p-2">
          <WorkspaceNav items={items.slice(4)} onNavigate={onClose} />
        </div>
        <Link to="/app/attendance?kiosk=1" onClick={onClose} className="mt-3 flex min-h-11 items-center gap-3 rounded-xl border border-gray-200 px-3 text-sm font-bold text-brand-700">
          <Icon name="qr" className="size-5" /> Check-in QR poster
        </Link>
      </Modal>
    </>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account options"
        className="flex items-center gap-2.5 rounded-xl py-1 pr-2 pl-1 hover:bg-gray-100"
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">{initials(user?.name)}</span>
        <span className="hidden text-left leading-tight lg:block">
          <span className="block max-w-40 truncate text-sm font-semibold">{user?.name}</span>
          <span className="block text-xs text-muted">{ROLES[user?.role]}</span>
        </span>
        <Icon name="chevronDown" className="size-4 text-gray-500" />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg">
          <Link role="menuitem" to="/app/settings" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm hover:bg-gray-50">
            <Icon name="settings" className="size-4 text-gray-500" /> Settings
          </Link>
          <Link role="menuitem" to="/app/attendance?kiosk=1" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm hover:bg-gray-50">
            <Icon name="qr" className="size-4 text-gray-500" /> Check-in QR poster
          </Link>
          <button role="menuitem" type="button" onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-red-700 hover:bg-red-50">
            <Icon name="logout" className="size-4" /> Log out
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function AppLayout() {
  const { gym, user, loading, logout, can } = useAuth();
  const [menu, setMenu] = useState(false);
  const [exitingDemo, setExitingDemo] = useState(false);
  const [compact, setCompact] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const location = useLocation();
  const desktop = useDesktopWorkspace();

  useEffect(() => setMenu(false), [location.pathname, location.search]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, String(compact));
    } catch {
      // The sidebar still works when storage is unavailable.
    }
  }, [compact]);

  if (loading) return <LoadingBlock label="Opening your gym…" />;
  if (exitingDemo) return <Navigate to="/" replace />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.must_change_password) return <Navigate to="/set-password" replace />;
  const nav = NAV.filter(({ to }) => {
    if (to === '/app/staff') return user.role === 'owner';
    if (to === '/app/reports') return can('view_reports');
    return true;
  });

  return (
    <div
      className="workspace-shell min-h-screen bg-canvas lg:pl-[var(--sidebar-width)] motion-safe:transition-[padding-left] motion-safe:duration-200"
      style={{ '--sidebar-width': compact ? '4.75rem' : '15rem' }}
    >
      <aside
        id="desktop-workspace-sidebar"
        className="no-print fixed inset-y-0 left-0 z-40 hidden w-[var(--sidebar-width)] flex-col gap-6 overflow-x-hidden overflow-y-auto bg-ink px-3.5 py-5 lg:flex motion-safe:transition-[width] motion-safe:duration-200"
      >
        <div className={cx('flex min-h-10 items-center', compact ? 'justify-center' : 'px-2')}>
          {compact ? (
            <Link to="/app" aria-label="GymSaathi overview" className="shrink-0 rounded-xl">
              <BrandMark className="size-12" />
            </Link>
          ) : <Logo light to="/app" />}
        </div>
        <WorkspaceNav compact={compact} items={nav} />
        <Link
          to="/app/attendance?kiosk=1"
          title={compact ? 'Check-in QR' : undefined}
          className={cx('mt-auto flex min-h-11 items-center rounded-xl border border-white/12 text-sm font-semibold text-white hover:border-signal/60', compact ? 'justify-center' : 'gap-3 px-3')}
        >
          <Icon name="qr" className="size-5 shrink-0 text-signal" />
          <span className={compact ? 'sr-only' : undefined}>Check-in QR</span>
        </Link>
      </aside>
      <header className="no-print sticky top-0 z-30 border-b border-gray-200 bg-white lg:bg-white/95 lg:backdrop-blur">
        <div className="mx-auto flex min-h-[60px] max-w-[1440px] items-center gap-3 px-4 max-[359px]:gap-2 max-[359px]:px-3 sm:px-7 lg:min-h-[68px] lg:px-9">
          <div className="lg:hidden"><Logo to="/app" /></div>
          <button
            type="button"
            className="hidden size-10 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 lg:inline-flex"
            aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-controls="desktop-workspace-sidebar"
            aria-expanded={!compact}
            onClick={() => setCompact((value) => !value)}
          >
            <Icon name={compact ? 'panelExpand' : 'panelCollapse'} className="size-5" />
          </button>
          <span className="hidden truncate border-l border-gray-200 pl-3 text-sm font-bold text-gray-700 lg:block">{gym?.name}</span>
          <div className="ml-auto flex items-center gap-1">
            <UserMenu />
          </div>
        </div>
      </header>
      <main className="workspace-content mx-auto max-w-[1440px] px-4 pt-4 pb-16 sm:px-7 sm:pt-9 lg:px-9">
        {gym?.is_demo ? (
          <div className="no-print mb-4 flex items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1 text-xs text-brand-900 sm:px-4 sm:text-sm">
            <p><strong>Demo gym</strong><span className="ml-2 text-muted">Read-only sample data</span></p>
            <button
              type="button"
              onClick={() => {
                setExitingDemo(true);
                logout();
              }}
              className="min-h-10 shrink-0 px-1 font-bold text-brand-700 hover:underline"
            >
              Exit demo
            </button>
          </div>
        ) : null}
        <Suspense fallback={<LoadingBlock />}><Outlet /></Suspense>
      </main>
      {!desktop ? <PhoneNav open={menu} onOpen={() => setMenu(true)} onClose={() => setMenu(false)} items={nav}
        moreActive={NAV.slice(4).some(({ to }) => location.pathname.startsWith(to))} /> : null}
    </div>
  );
}
