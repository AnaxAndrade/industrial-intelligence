import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Download, ArrowUpDown, ChevronLeft, ChevronRight, Check, ExternalLink, X, MapPin, Tag, Filter, SearchX } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { useEvents, useNow } from '@/hooks/useData';
import { CAMERA_BY_ID, FACILITY_BY_ID, ZONES, ZONE_BY_ID } from '@/data/facilities';
import { CATEGORIES, categoryName, moduleName } from '@/data/modules';
import { DATA_START, DEMO_TODAY } from '@/data/clock';
import { eventDuration, eventsInRange } from '@/utils/analytics';
import { addDays, fmtDate, fmtDuration, fmtTimeSec, parseDateKey, DAY } from '@/utils/time';
import { REVIEW_META, REVIEW_ORDER } from '@/utils/risk';
import { downloadCsv } from '@/utils/csv';
import type { ReviewStatus, RiskEvent } from '@/types';
import { Card, EmptyState, PageHeader, Segmented, Select } from '@/components/common/ui';
import { Confidence, DemoBadge, ModuleBadge, ReviewBadge, SeverityBadge } from '@/components/common/Badges';
import { FacilitySelect, ModuleFilter } from '@/components/common/filters';
import { cn } from '@/utils/cn';

type SortKey = 'time' | 'severity' | 'confidence' | 'duration';
const PAGE = 25;

export function EventsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const facilityId = useAppStore((s) => s.facilityId);
  const setFacility = useAppStore((s) => s.setFacility);
  const module = useAppStore((s) => s.module);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const update = useAppStore((s) => s.updateEventStatus);
  const events = useEvents();
  const now = useNow();

  const from = params.get('from') ?? addDays(DEMO_TODAY, -6);
  const to = params.get('to') ?? DEMO_TODAY;
  const zone = params.get('zone') ?? '';
  const category = params.get('category') ?? '';
  const severity = params.get('severity') ?? '';
  const status = params.get('status') ?? '';
  const q = params.get('q') ?? '';
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'time', dir: -1 });
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [moreFilters, setMoreFilters] = useState(false);

  useEffect(() => {
    const f = params.get('facility');
    if (f && f !== facilityId) setFacility(f);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete('facility');
    setParams(next, { replace: true });
    setPage(0);
  };
  const preset = (days: number) => {
    const next = new URLSearchParams(params);
    next.set('from', addDays(DEMO_TODAY, -(days - 1)));
    next.set('to', DEMO_TODAY);
    setParams(next, { replace: true });
    setPage(0);
  };

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let l = eventsInRange(events, parseDateKey(from), parseDateKey(to) + DAY).filter(
      (e) =>
        (facilityId === 'all' || e.facility_id === facilityId) &&
        (module === 'all' || e.module_id === module) &&
        (!zone || e.zone_id === zone) &&
        (!category || e.category_id === category) &&
        (!severity || e.severity === severity) &&
        (!status || e.status === status),
    );
    if (s)
      l = l.filter((e) => {
        const z = ZONE_BY_ID.get(e.zone_id)!;
        return `${e.id} ${categoryName(e.category_id)} ${z.name} ${z.code} ${CAMERA_BY_ID.get(e.camera_id)?.camera_identifier} ${e.description}`.toLowerCase().includes(s);
      });
    const val = (e: RiskEvent) => (sort.key === 'time' ? e.start_timestamp : sort.key === 'severity' ? (e.severity === 'critical' ? 2 : 1) * 1e13 + e.start_timestamp : sort.key === 'confidence' ? e.confidence : eventDuration(e, now));
    return l.sort((a, b) => (val(a) - val(b)) * sort.dir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, from, to, facilityId, module, zone, category, severity, status, q, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const zones = ZONES.filter((z) => facilityId === 'all' || z.facility_id === facilityId);
  const activeChips = [
    zone && { k: 'zone', label: `Zone: ${ZONE_BY_ID.get(zone)?.code} ${ZONE_BY_ID.get(zone)?.name}` },
    category && { k: 'category', label: `Category: ${categoryName(category)}` },
    severity && { k: 'severity', label: `Severity: ${severity}` },
    status && { k: 'status', label: `Status: ${REVIEW_META[status as ReviewStatus]?.label}` },
    q && { k: 'q', label: `Search: “${q}”` },
  ].filter(Boolean) as { k: string; label: string }[];

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const bulk = (st: ReviewStatus) => {
    selected.forEach((id) => update(id, st));
    setSelected(new Set());
  };
  const exportCsv = () =>
    downloadCsv(
      `events_${from}_${to}.csv`,
      filtered.map((e) => ({
        event_id: e.id,
        timestamp: `${fmtDate(e.start_timestamp, { year: true })} ${fmtTimeSec(e.start_timestamp)}`,
        facility: FACILITY_BY_ID.get(e.facility_id)?.name,
        zone: ZONE_BY_ID.get(e.zone_id)?.name,
        camera: CAMERA_BY_ID.get(e.camera_id)?.camera_identifier,
        module: moduleName(e.module_id),
        category: categoryName(e.category_id),
        severity: e.severity,
        confidence: e.confidence,
        duration_s: Math.round(eventDuration(e, now)),
        review_status: e.status,
        description: e.description,
      })),
    );

  const SortTh = ({ k, children }: { k: SortKey; children: React.ReactNode }) => (
    <th className="px-3 py-2 font-medium">
      <button className={cn('inline-flex items-center gap-1 hover:text-slate-800', sort.key === k && 'text-slate-800')} onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : -1 }))}>
        {children} <ArrowUpDown className="h-3 w-3" />
      </button>
    </th>
  );

  return (
    <div>
      <PageHeader
        title="Events & Investigations"
       
        actions={
          <button className="btn-secondary" onClick={exportCsv} disabled={!filtered.length}>
            <Download className="h-4 w-4" /> Export
          </button>
        }
      />
      <div className="mb-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-slate-400" />
            <input className="input w-full pl-8" placeholder="Search events…" value={q} onChange={(e) => set('q', e.target.value)} />
          </label>
          <div className="w-full md:hidden"><FacilitySelect className="w-full" /></div>
          <ModuleFilter />
          <Segmented value={from === DEMO_TODAY ? '1' : from === addDays(DEMO_TODAY, -6) && to === DEMO_TODAY ? '7' : from === addDays(DEMO_TODAY, -29) && to === DEMO_TODAY ? '30' : ''} onChange={(v) => preset(Number(v))} options={[{ value: '1', label: 'Today' }, { value: '7', label: '7d' }, { value: '30', label: '30d' }]} />
          <button className={cn('btn-secondary', moreFilters && 'border-indigo-300 text-indigo-700')} onClick={() => setMoreFilters((m) => !m)}>
            <Filter className="h-4 w-4" /> Filters{activeChips.length ? ` (${activeChips.length})` : ''}
          </button>
        </div>
        {moreFilters && (
          <div className="fade-in flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <input type="date" className="input w-[140px]" value={from} min={DATA_START} max={to} onChange={(e) => e.target.value && set('from', e.target.value)} aria-label="From date" />
              <span className="text-slate-400">–</span>
              <input type="date" className="input w-[140px]" value={to} min={from} max={DEMO_TODAY} onChange={(e) => e.target.value && set('to', e.target.value)} aria-label="To date" />
            </div>
            <Select label="Zone" icon={MapPin} value={zone} onChange={(v) => set('zone', v)} options={[{ value: '', label: 'All zones' }, ...zones.map((z) => ({ value: z.id, label: `${FACILITY_BY_ID.get(z.facility_id)!.code} · ${z.code} ${z.name}` }))]} className="w-48" />
            <Select label="Category" icon={Tag} value={category} onChange={(v) => set('category', v)} options={[{ value: '', label: 'All categories' }, ...CATEGORIES.filter((c) => module === 'all' || c.module_id === module).map((c) => ({ value: c.id, label: c.name }))]} className="w-52" />
            <Select label="Severity" value={severity} onChange={(v) => set('severity', v)} options={[{ value: '', label: 'Any severity' }, { value: 'critical', label: 'Critical' }, { value: 'warning', label: 'Warning' }]} className="w-36" />
            <Select label="Review status" value={status} onChange={(v) => set('status', v)} options={[{ value: '', label: 'Any status' }, ...REVIEW_ORDER.map((s) => ({ value: s, label: REVIEW_META[s].label }))]} className="w-44" />
          </div>
        )}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeChips.map((c) => (
              <button key={c.k} onClick={() => set(c.k, '')} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700 hover:bg-indigo-100">
                {c.label} <X className="h-3 w-3" />
              </button>
            ))}
            <button className="text-xs text-slate-500 hover:underline" onClick={() => { setParams({ from, to }); setPage(0); }}>
              Clear all
            </button>
          </div>
        )}
      </div>

      {selected.size > 0 && (
        <div className="fade-in mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm">
          <b className="font-medium text-indigo-900">{selected.size} selected</b>
          <button className="btn-primary py-1" onClick={() => bulk('acknowledged')}>Acknowledge</button>
          <button className="btn-secondary py-1" onClick={() => bulk('investigating')}>Mark for investigation</button>
          <button className="btn-secondary py-1" onClick={() => bulk('resolved')}>Resolve</button>
          <button className="btn-ghost py-1" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      <Card>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-sm">
          <span className="text-slate-600">
            <b className="font-semibold text-slate-900">{filtered.length.toLocaleString('en-US')}</b> events · {fmtDate(from)} – {fmtDate(to, { year: true })}
          </span>
        </div>
        {filtered.length === 0 ? (
          <EmptyState icon={SearchX} title="No events found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="w-10 px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label="Select page"
                      className="accent-indigo-600"
                      checked={rows.length > 0 && rows.every((r) => selected.has(r.id))}
                      onChange={(e) => setSelected((s) => { const n = new Set(s); rows.forEach((r) => (e.target.checked ? n.add(r.id) : n.delete(r.id))); return n; })}
                    />
                  </th>
                  <SortTh k="time">Timestamp</SortTh>
                  <th className="px-3 py-2 font-medium">Zone</th>
                  <th className="px-3 py-2 font-medium">Event</th>
                  <SortTh k="severity">Severity</SortTh>
                  <SortTh k="confidence">Confidence</SortTh>
                  <SortTh k="duration">Duration</SortTh>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => {
                  const z = ZONE_BY_ID.get(e.zone_id)!;
                  return (
                    <tr key={e.id} onClick={() => openDrawer({ type: 'event', id: e.id })} className={cn('cursor-pointer border-t border-slate-100 hover:bg-slate-50', selected.has(e.id) && 'bg-indigo-50/40')}>
                      <td className="px-3 py-2" onClick={(ev) => ev.stopPropagation()}>
                        <input type="checkbox" aria-label={`Select ${e.id}`} className="accent-indigo-600" checked={selected.has(e.id)} onChange={() => toggle(e.id)} />
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="text-slate-800">{fmtDate(e.start_timestamp)} <span className="font-mono text-xs">{fmtTimeSec(e.start_timestamp)}</span></div>
                        <div className="font-mono text-[11px] text-slate-400">{e.id}</div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="text-slate-800">{z.code} {z.name}</div>
                        <div className="text-xs text-slate-500">{FACILITY_BY_ID.get(e.facility_id)!.shortName}</div>
                      </td>
                      <td className="px-3 py-2 text-slate-800">{categoryName(e.category_id)}</td>
                      <td className="px-3 py-2"><SeverityBadge severity={e.severity} size="xs" /></td>
                      <td className="px-3 py-2"><Confidence value={e.confidence} compact /></td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{e.end_timestamp ? fmtDuration(e.duration_seconds) : <span className="font-medium text-red-600">Ongoing · {fmtDuration(eventDuration(e, now))}</span>}</td>
                      <td className="px-3 py-2"><ReviewBadge status={e.status} size="xs" /></td>
                      <td className="px-3 py-2 text-right whitespace-nowrap" onClick={(ev) => ev.stopPropagation()}>
                        {e.status === 'new' && (
                          <button className="btn-ghost px-2 py-1 text-xs text-indigo-700" onClick={() => update(e.id, 'acknowledged')} title="Acknowledge">
                            <Check className="h-3.5 w-3.5" /> Ack
                          </button>
                        )}
                        <button className="btn-ghost px-2 py-1 text-xs" onClick={() => navigate(`/events/${e.id}`)} title="Open investigation">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > PAGE && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-sm">
            <span className="text-slate-500">
              {page * PAGE + 1}–{Math.min(filtered.length, (page + 1) * PAGE)} of {filtered.length.toLocaleString('en-US')}
            </span>
            <div className="flex items-center gap-1">
              <button className="btn-secondary px-2 py-1" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 text-slate-600 tabular-nums">{page + 1} / {pages}</span>
              <button className="btn-secondary px-2 py-1" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
