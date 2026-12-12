import { useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Search, MapPin, Cctv, FileWarning, CornerDownLeft, X, CheckCircle2, Info, AlertTriangle, AlertOctagon, ArrowRight } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { CAMERAS, FACILITY_BY_ID, ZONES, ZONE_BY_ID } from '@/data/facilities';
import { categoryName } from '@/data/modules';
import { fmtDate, fmtTime } from '@/utils/time';
import { AppSidebar, navFor } from './AppSidebar';
import { usePlan } from '@/stores/authStore';
import { hasRealtime } from '@/auth/access';
import { AppHeader } from './AppHeader';
import { GlobalDrawer } from '@/components/events/GlobalDrawer';
import { cn } from '@/utils/cn';

export function AppShell() {
  const tick = useAppStore((s) => s.tick);
  const setSearch = useAppStore((s) => s.setSearchOpen);
  const live = hasRealtime(usePlan());
  // The live camera simulation (new events, alerts, toasts) only runs for plans with real-time monitoring
  useEffect(() => {
    if (!live) return;
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [tick, live]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setSearch]);

  return (
    <div className="flex min-h-screen">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader />
        <main className="min-w-0 flex-1 px-3 py-4 sm:px-5 sm:py-5">
          <Outlet />
        </main>
      </div>
      <GlobalDrawer />
      <SearchPalette />
      <Toaster />
    </div>
  );
}

function Toaster() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const drawerOpen = useAppStore((s) => s.drawer.length > 0);
  const navigate = useNavigate();
  const icons = { success: CheckCircle2, info: Info, warning: AlertTriangle, critical: AlertOctagon };
  const tones = { success: 'text-emerald-600', info: 'text-indigo-500', warning: 'text-amber-500', critical: 'text-red-600' };
  return (
    <div className={cn('no-print pointer-events-none fixed bottom-4 left-1/2 z-[90] flex w-[min(92vw,380px)] -translate-x-1/2 flex-col gap-2 sm:left-auto sm:translate-x-0', drawerOpen ? 'sm:right-[456px]' : 'sm:right-4')}>
      {toasts.map((t) => {
        const Icon = icons[t.tone];
        return (
          <div key={t.id} className={cn('fade-in pointer-events-auto flex gap-3 rounded-xl border bg-white p-3 shadow-lg', t.tone === 'critical' ? 'border-red-200' : 'border-slate-200')}>
            <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', tones[t.tone])} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-slate-900">{t.title}</div>
              {t.body && <div className="text-xs text-slate-500">{t.body}</div>}
              {t.eventId && (
                <button
                  className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                  onClick={() => {
                    openDrawer({ type: 'event', id: t.eventId! });
                    dismiss(t.id);
                  }}
                >
                  View event <ArrowRight className="h-3 w-3" />
                </button>
              )}
              {t.link && (
                <button
                  className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                  onClick={() => {
                    navigate(t.link!.to);
                    dismiss(t.id);
                  }}
                >
                  {t.link.label} <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
            <button onClick={() => dismiss(t.id)} className="self-start text-slate-400 hover:text-slate-600" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

interface Result {
  key: string;
  kind: 'Page' | 'Zone' | 'Camera' | 'Event';
  title: string;
  sub: string;
  run: () => void;
}

function SearchPalette() {
  const open = useAppStore((s) => s.searchOpen);
  const setOpen = useAppStore((s) => s.setSearchOpen);
  const events = useAppStore((s) => s.events);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const setFacility = useAppStore((s) => s.setFacility);
  const navigate = useNavigate();
  const plan = usePlan();
  const live = hasRealtime(plan);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ('');
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const results = useMemo<Result[]>(() => {
    const s = q.trim().toLowerCase();
    const out: Result[] = [];
    const pages = navFor(plan).filter((n) => !s || n.label.toLowerCase().includes(s)).map((n) => ({ key: n.to, kind: 'Page' as const, title: n.label, sub: 'Go to page', run: () => navigate(n.to) }));
    out.push(...pages.slice(0, s ? 3 : 4));
    if (!s) return out;
    for (const z of ZONES) {
      const fac = FACILITY_BY_ID.get(z.facility_id)!;
      if (`${z.code} ${z.name} ${fac.name}`.toLowerCase().includes(s))
        out.push({ key: z.id, kind: 'Zone', title: `${z.code} — ${z.name}`, sub: fac.name, run: () => { setFacility(z.facility_id); if (live) navigate('/monitoring'); openDrawer({ type: 'zone', id: z.id }); } });
    }
    for (const c of CAMERAS) {
      if (`${c.name} ${c.camera_identifier}`.toLowerCase().includes(s))
        out.push({ key: c.id, kind: 'Camera', title: c.name, sub: `${c.camera_identifier} · ${FACILITY_BY_ID.get(c.facility_id)!.shortName}`, run: () => openDrawer({ type: 'camera', id: c.id }) });
    }
    let n = 0;
    for (let i = events.length - 1; i >= 0 && n < 8; i--) {
      const e = events[i];
      const z = ZONE_BY_ID.get(e.zone_id)!;
      if (`${e.id} ${categoryName(e.category_id)} ${z.name}`.toLowerCase().includes(s)) {
        n++;
        out.push({ key: e.id, kind: 'Event', title: `${e.id} · ${categoryName(e.category_id)}`, sub: `${z.code} ${z.name} · ${fmtDate(e.start_timestamp)} ${fmtTime(e.start_timestamp)} · ${e.severity}`, run: () => openDrawer({ type: 'event', id: e.id }) });
      }
    }
    return out.slice(0, 18);
  }, [q, events, navigate, openDrawer, setFacility, plan, live]);

  if (!open) return null;
  const run = (r: Result) => {
    r.run();
    setOpen(false);
  };
  const icon = { Page: ArrowRight, Zone: MapPin, Camera: Cctv, Event: FileWarning };

  return (
    <div className="fixed inset-0 z-[85] flex items-start justify-center bg-slate-950/40 p-4 pt-[12vh]" onClick={() => setOpen(false)}>
      <div className="fade-in w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-slate-100 px-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false);
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              if (e.key === 'Enter' && results[active]) run(results[active]);
            }}
            placeholder="Search events, zones, cameras… (e.g. “forklift”, “EV-1”, “Welding”)"
            className="h-12 flex-1 bg-transparent text-sm outline-none"
          />
          <kbd className="rounded border border-slate-200 px-1.5 font-mono text-[10px] text-slate-400">ESC</kbd>
        </div>
        <div className="scroll-thin max-h-[50vh] overflow-y-auto p-1.5">
          {results.length === 0 && <p className="p-6 text-center text-sm text-slate-500">No matching events, zones or cameras.</p>}
          {results.map((r, i) => {
            const Icon = icon[r.kind];
            return (
              <button key={r.kind + r.key} onMouseEnter={() => setActive(i)} onClick={() => run(r)} className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left', i === active && 'bg-indigo-50')}>
                <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-800">{r.title}</span>
                  <span className="block truncate text-xs text-slate-500">{r.sub}</span>
                </span>
                <span className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">{r.kind}</span>
                {i === active && <CornerDownLeft className="h-3.5 w-3.5 text-slate-400" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
