import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Menu, Search, ChevronRight, LogOut, Settings, RotateCcw, User, Pause, Play, Info, AlertOctagon, AlertTriangle, Cctv } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { FacilitySelect } from '@/components/common/filters';
import { DemoBadge } from '@/components/common/Badges';
import { CURRENT_USER } from '@/data/facilities';
import { fmtRelative, fmtTimeSec } from '@/utils/time';
import { cn } from '@/utils/cn';
import { NAV } from './AppSidebar';
import { useAuthStore, usePlan } from '@/stores/authStore';
import { PLAN_META, hasRealtime } from '@/auth/access';

function useClickOutside(ref: React.RefObject<HTMLElement>, cb: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && cb();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, cb]);
}

export function AppHeader() {
  const loc = useLocation();
  const setMobile = useAppStore((s) => s.setMobileNav);
  const setSearch = useAppStore((s) => s.setSearchOpen);
  const live = hasRealtime(usePlan());
  const nav = NAV.find((n) => (n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to)));
  const detail = loc.pathname.match(/^\/(events|analysis)\/([^/]+)/);
  const crumb = detail ? (detail[1] === 'events' ? { to: '/events', label: 'Events' } : { to: '/analysis', label: 'Footage Analysis' }) : null;

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white/90 px-3 backdrop-blur sm:gap-3 sm:px-5">
      <button className="btn-ghost px-2 lg:hidden" onClick={() => setMobile(true)} aria-label="Open navigation">
        <Menu className="h-5 w-5" />
      </button>
      {detail && crumb && (
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm">
          <Link to={crumb.to} className="whitespace-nowrap text-slate-500 hover:text-slate-800">{crumb.label}</Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
          <span className="truncate font-medium text-slate-900">{detail[2]}</span>
        </nav>
      )}
      <DemoBadge className="hidden sm:inline-flex" />
      <div className="flex-1" />
      <div className="hidden md:block">
        <FacilitySelect className="w-56 xl:w-64" />
      </div>
      <button onClick={() => setSearch(true)} className="input hidden w-48 items-center gap-2 text-left text-slate-400 hover:border-slate-300 lg:flex xl:w-60">
        <Search className="h-4 w-4" />
        <span className="flex-1 text-sm">Search…</span>
        <kbd className="rounded border border-slate-200 bg-slate-50 px-1 font-mono text-[10px]">⌘K</kbd>
      </button>
      <button onClick={() => setSearch(true)} className="btn-ghost px-2 lg:hidden" aria-label="Search">
        <Search className="h-5 w-5" />
      </button>
      {live && <LiveIndicator />}
      {live && <Notifications />}
      <UserMenu />
    </header>
  );
}

function LiveIndicator() {
  const running = useAppStore((s) => s.simRunning);
  const last = useAppStore((s) => s.lastUpdate);
  const setRunning = useAppStore((s) => s.setSimRunning);
  return (
    <button
      onClick={() => setRunning(!running)}
      title={running ? 'Simulated live feed — click to pause' : 'Simulation paused — click to resume'}
      className={cn('hidden items-center gap-2 rounded-lg border px-2.5 py-1 text-xs sm:flex', running ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-500')}
    >
      <span className="relative flex h-2 w-2">
        {running && <span className="pulse-ring absolute inset-0 rounded-full bg-emerald-500" />}
        <span className={cn('relative h-2 w-2 rounded-full', running ? 'bg-emerald-500' : 'bg-slate-400')} />
      </span>
      <span className="font-medium whitespace-nowrap">{running ? 'Live' : 'Paused'}</span>
      <span className="hidden font-mono text-slate-500 tabular-nums xl:inline">{fmtTimeSec(last)}</span>
    </button>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const notifications = useAppStore((s) => s.notifications);
  const markRead = useAppStore((s) => s.markNotificationRead);
  const markAll = useAppStore((s) => s.markAllRead);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const now = useAppStore((s) => s.simNow);
  const unread = notifications.filter((n) => !n.read).length;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="btn-ghost relative px-2" aria-label={`Notifications (${unread} unread)`}>
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute top-0.5 right-0.5 min-w-4 rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white tabular-nums">{unread}</span>}
      </button>
      {open && (
        <div className="fade-in absolute right-0 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2.5">
            <div className="text-sm font-semibold">Notifications</div>
            <button onClick={markAll} className="text-xs font-medium text-indigo-600 hover:underline">Mark all as read</button>
          </div>
          <div className="scroll-thin max-h-[60vh] overflow-y-auto">
            {notifications.length === 0 && <p className="p-6 text-center text-sm text-slate-500">You're all caught up.</p>}
            {notifications.map((n) => {
              const Icon = n.severity === 'critical' ? AlertOctagon : n.severity === 'warning' ? AlertTriangle : n.severity === 'info' ? Cctv : Info;
              return (
                <button
                  key={n.id}
                  onClick={() => {
                    markRead(n.id);
                    if (n.eventId) openDrawer({ type: 'event', id: n.eventId });
                    setOpen(false);
                  }}
                  className={cn('flex w-full gap-2.5 border-b border-slate-50 px-3 py-2.5 text-left hover:bg-slate-50', !n.read && 'bg-indigo-50/40')}
                >
                  <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', n.severity === 'critical' ? 'text-red-600' : n.severity === 'warning' ? 'text-amber-500' : 'text-slate-400')} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800">{n.title}</span>
                    <span className="block truncate text-xs text-slate-500">{n.body}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-400">{fmtRelative(n.at, now)}</span>
                </button>
              );
            })}
          </div>
          <div className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-400">Notifications are generated by the demo simulation.</div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const reset = useAppStore((s) => s.resetDemo);
  const pushToast = useAppStore((s) => s.pushToast);
  const navigate = useNavigate();
  const session = useAuthStore((s) => s.session);
  const signOut = useAuthStore((s) => s.signOut);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-lg p-1 hover:bg-slate-100" aria-label="User menu">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">{CURRENT_USER.initials}</span>
      </button>
      {open && (
        <div className="fade-in absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          <div className="border-b border-slate-100 px-3 py-2">
            <div className="text-sm font-medium">{CURRENT_USER.name}</div>
            <div className="truncate text-xs text-slate-500">{session?.email}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {session && <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">{PLAN_META[session.plan].label}</span>}
              <DemoBadge />
            </div>
          </div>
          {[
            { icon: User, label: 'Profile', fn: () => pushToast({ tone: 'info', title: 'Profile', body: 'Profile management is not part of this prototype.' }) },
            { icon: Settings, label: 'Settings', fn: () => navigate('/settings') },
            { icon: RotateCcw, label: 'Reset demo data', fn: reset },
            {
              icon: LogOut,
              label: 'Sign out',
              fn: () => {
                signOut();
                navigate('/login', { replace: true });
              },
            },
          ].map((i) => (
            <button
              key={i.label}
              onClick={() => {
                i.fn();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
            >
              <i.icon className="h-4 w-4 text-slate-400" /> {i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
