import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Radio, ScanSearch, CalendarRange, FileSearch, BarChart3, Building2, Cctv, Settings, ChevronsLeft, ChevronsRight, ShieldCheck, X } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { useAnalysisStore } from '@/stores/analysisStore';
import { useOngoing } from '@/hooks/useData';
import { CURRENT_USER } from '@/data/facilities';
import { cn } from '@/utils/cn';
import { useMemo } from 'react';
import { DEMO_NOW } from '@/data/clock';
import { usePlan, useAuthStore } from '@/stores/authStore';
import { PLAN_META, canAccess, type Plan } from '@/auth/access';

export const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/monitoring', label: 'Real-time Monitoring', icon: Radio },
  { to: '/analysis', label: 'Footage Analysis', icon: ScanSearch },
  { to: '/timeline', label: 'Daily Timeline', icon: CalendarRange },
  { to: '/events', label: 'Events & Investigations', icon: FileSearch },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/facilities', label: 'Facilities & Zones', icon: Building2 },
  { to: '/cameras', label: 'Cameras', icon: Cctv },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const navFor = (plan: Plan) => NAV.filter((n) => canAccess(plan, n.to));

export function AppSidebar() {
  const plan = usePlan();
  const email = useAuthStore((s) => s.session?.email);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggle = useAppStore((s) => s.toggleSidebar);
  const mobileOpen = useAppStore((s) => s.mobileNavOpen);
  const setMobile = useAppStore((s) => s.setMobileNav);
  const ongoing = useOngoing();
  const events = useAppStore((s) => s.events);
  const liveCritical = ongoing.filter((e) => e.severity === 'critical').length;
  const analyzing = useAnalysisStore((s) => s.analyses.filter((a) => a.status === 'processing').length);
  const newToday = useMemo(() => {
    let n = 0;
    for (let i = events.length - 1; i >= 0 && events[i].start_timestamp > DEMO_NOW - 14 * 3600_000; i--) if (events[i].status === 'new') n++;
    return n;
  }, [events]);
  const badges: Record<string, { n: number; tone: string; title: string } | undefined> = {
    '/monitoring': liveCritical ? { n: liveCritical, tone: 'bg-red-600', title: 'Ongoing critical events' } : undefined,
    '/analysis': analyzing ? { n: analyzing, tone: 'bg-indigo-500', title: 'Analyses in progress' } : undefined,
    '/events': newToday ? { n: newToday, tone: 'bg-indigo-500', title: 'Unreviewed events today' } : undefined,
  };
  const wide = !collapsed || mobileOpen;

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden" onClick={() => setMobile(false)} />}
      <aside
        className={cn(
          'no-print fixed inset-y-0 left-0 z-50 flex flex-col bg-navy-900 text-slate-300 transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          wide ? 'w-64' : 'w-[68px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-white/5 px-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <ShieldCheck className="h-4.5 w-4.5" />
          </span>
          {wide && (
            <div className="min-w-0 flex-1 leading-tight">
              <div className="text-sm font-semibold text-white">Ergopy Vision</div>
              <div className="text-[10px] tracking-wide text-slate-400 uppercase">Industrial Intelligence</div>
            </div>
          )}
          <button className="rounded p-1 text-slate-400 hover:bg-white/10 lg:hidden" onClick={() => setMobile(false)} aria-label="Close navigation">
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
          {navFor(plan).map((item) => {
            const b = badges[item.to];
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobile(false)}
                title={!wide ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition',
                    isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute top-1.5 bottom-1.5 -left-2.5 w-1 rounded-r bg-indigo-400" />}
                    <item.icon className={cn('h-[18px] w-[18px] shrink-0', isActive && 'text-indigo-300')} />
                    {wide && <span className="flex-1 truncate">{item.label}</span>}
                    {b && (
                      <span title={b.title} className={cn('rounded-full px-1.5 text-[10px] font-bold text-white tabular-nums', b.tone, !wide && 'absolute top-0.5 right-0.5 px-1')}>
                        {b.n}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
        <div className="border-t border-white/5 p-2.5">
          <div className={cn('flex items-center gap-2.5 rounded-lg p-1.5', wide && 'bg-white/5')}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/30 text-xs font-semibold text-indigo-100">{CURRENT_USER.initials}</span>
            {wide && (
              <div className="min-w-0 leading-tight">
                <div className="truncate text-sm font-medium text-slate-100">{CURRENT_USER.name}</div>
                <div className="truncate text-xs text-slate-400" title={email}>{PLAN_META[plan].label}</div>
              </div>
            )}
          </div>
          <button onClick={toggle} className="mt-2 hidden h-8 w-full items-center justify-center gap-2 rounded-lg text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200 lg:flex">
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
          </button>
        </div>
      </aside>
    </>
  );
}
