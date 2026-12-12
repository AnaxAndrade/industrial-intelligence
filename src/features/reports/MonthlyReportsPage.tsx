import { useMemo, useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend as RLegend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Printer, Gauge, ListChecks, CheckCircle2, AlertTriangle, AlertOctagon, ArrowLeftRight, ChevronDown, FileSpreadsheet, ChevronRight, CalendarRange } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { useEvents, useSimulatedLoading } from '@/hooks/useData';
import { usePlan } from '@/stores/authStore';
import { canAccess } from '@/auth/access';
import { FACILITIES, FACILITY_BY_ID, ZONE_BY_ID, CAMERA_BY_ID } from '@/data/facilities';
import { DATA_START, DEMO_NOW, DEMO_TODAY } from '@/data/clock';
import { categoryName, moduleName } from '@/data/modules';
import { buildMonthReport, change, type MonthReport } from '@/utils/analytics';
import { DOW, addMonths, daysInMonth, fmtDate, fmtHour, fmtMinutes, fmtMonth, fmtTimeSec } from '@/utils/time';
import { downloadCsv } from '@/utils/csv';
import { RISK_META } from '@/utils/risk';
import { Card, CardHeader, Delta, EmptyState, MetricCard, PageHeader, Segmented, Select, Skeleton } from '@/components/common/ui';
import { DemoBadge, ModuleBadge, StatusBadge } from '@/components/common/Badges';
import { FacilitySelect, ModuleFilter } from '@/components/common/filters';
import { cn } from '@/utils/cn';
import { AutomatedReportingBadge, AutomatedReportingButton } from './AutomatedReporting';

const MONTHS = (() => {
  const out: string[] = [];
  for (let m = DATA_START.slice(0, 7); m <= DEMO_TODAY.slice(0, 7); m = addMonths(m, 1)) out.push(m);
  return out.reverse();
})();

const C = { normal: RISK_META.normal.hex, warning: RISK_META.warning.hex, critical: RISK_META.critical.hex, unavailable: RISK_META.unavailable.hex, prev: '#a5b4fc', primary: '#4f46e5' };
const axis = { fontSize: 11, fill: '#64748b' };
const tooltipStyle = { fontSize: 12, borderRadius: 8, border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(15,23,42,.08)' };

/** Drill into a subset of the month's events: the Events page when the plan has it, otherwise the event-list drawer. */
function useDrill(r: MonthReport) {
  const navigate = useNavigate();
  const openDrawer = useAppStore((s) => s.openDrawer);
  const plan = usePlan();
  return (url: string, title: string, match: (e: MonthReport['events'][number]) => boolean) => {
    if (canAccess(plan, '/events')) return navigate(url);
    const ids = r.events.filter(match).map((e) => e.id).reverse();
    openDrawer({ type: 'eventList', title, subtitle: `${fmtMonth(r.month)} · ${ids.length} events`, eventIds: ids });
  };
}

export function MonthlyReportsPage() {
  const facilityId = useAppStore((s) => s.facilityId);
  const module = useAppStore((s) => s.module);
  const month = useAppStore((s) => s.reportMonth);
  const setMonth = useAppStore((s) => s.setReportMonth);
  const events = useEvents();
  const outages = useAppStore((s) => s.outages);
  const loading = useSimulatedLoading([facilityId, module, month], 450);
  const facilityIds = facilityId === 'all' ? FACILITIES.map((f) => f.id) : [facilityId];
  const report = useMemo(
    () => buildMonthReport({ facilityIds, month, module, events, outages, now: DEMO_NOW }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [facilityId, month, module, events, outages],
  );
  const scope = facilityId === 'all' ? 'All facilities' : FACILITY_BY_ID.get(facilityId)!.name;
  const partial = month === DEMO_TODAY.slice(0, 7);

  const exportEvents = () =>
    downloadCsv(
      `report_events_${month}_${facilityId}_${module}.csv`,
      report.events.map((e) => ({
        event_id: e.id,
        date: fmtDate(e.start_timestamp, { year: true }),
        time: fmtTimeSec(e.start_timestamp),
        facility: FACILITY_BY_ID.get(e.facility_id)?.name,
        zone: ZONE_BY_ID.get(e.zone_id)?.name,
        camera: CAMERA_BY_ID.get(e.camera_id)?.camera_identifier,
        module: moduleName(e.module_id),
        category: categoryName(e.category_id),
        severity: e.severity,
        confidence: e.confidence,
        duration_s: e.duration_seconds,
        review_status: e.status,
      })),
    );
  const exportSummary = () =>
    downloadCsv(
      `report_summary_${month}_${facilityId}_${module}.csv`,
      report.zones.map((z) => ({
        month,
        module,
        facility: z.facilityName,
        zone: `${z.zone.code} ${z.zone.name}`,
        monitored_hours: z.monitoredH.toFixed(1),
        events: z.events,
        warning: z.warning,
        critical: z.critical,
        weighted_rate_per_100h: z.rate.toFixed(2),
        prev_weighted_rate_per_100h: z.prevRate?.toFixed(2) ?? '',
        ergonomic_exposure_min: z.exposureMin.toFixed(1),
      })),
    );

  return (
    <div>
      <PageHeader
        title="Monthly Reports"
        meta={<AutomatedReportingBadge />}
        actions={
          <>
            <AutomatedReportingButton />
            <ExportMenu onEvents={exportEvents} onSummary={exportSummary} />
            <button className="btn-secondary no-print px-2.5" onClick={() => window.print()} aria-label="Print" title="Print">
              <Printer className="h-4 w-4" />
            </button>
          </>
        }
      />
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <div className="w-full md:hidden"><FacilitySelect className="w-full" /></div>
        <Select label="Month" icon={CalendarRange} value={month} onChange={setMonth} options={MONTHS.map((m) => ({ value: m, label: fmtMonth(m) + (m === DEMO_TODAY.slice(0, 7) ? ' (to date)' : '') }))} className="w-full sm:w-48" />
        <ModuleFilter />
      </div>

      <KpiRow report={report} loading={loading} />

      {report.totals.total === 0 && !loading ? (
        <Card>
          <EmptyState title="No events in this period" body="Try another month, facility or module." />
        </Card>
      ) : (
        <>
          <div className="mb-4 grid gap-4 xl:grid-cols-12">
            <TrendCard report={report} loading={loading} className="xl:col-span-8" />
            <DistributionCard report={report} loading={loading} className="xl:col-span-4" />
          </div>
          <div className="mb-4 grid gap-4 xl:grid-cols-12">
            <ZonesCard report={report} className="xl:col-span-7" />
            <CategoriesCard report={report} className="xl:col-span-5" />
          </div>
          {facilityId === 'all' && <FacilityComparison report={report} />}
          <PeakTimesCard report={report} className="mb-4" />
          {module === 'ergonomics' && <ErgonomicsSection report={report} />}
          {module === 'safety' && <SafetySection report={report} />}
        </>
      )}
    </div>
  );
}

function ExportMenu({ onEvents, onSummary }: { onEvents: () => void; onSummary: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  return (
    <div ref={ref} className="no-print relative">
      <button className="btn-primary" onClick={() => setOpen((o) => !o)}>
        <Download className="h-4 w-4" /> Export <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div className="fade-in absolute right-0 z-20 mt-1 w-48 rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
          {[
            { label: 'Events (CSV)', sub: 'All events matching active filters', fn: onEvents },
            { label: 'Zone summary (CSV)', sub: 'Normalized rates per zone', fn: onSummary },
          ].map((o) => (
            <button key={o.label} onClick={() => { o.fn(); setOpen(false); }} className="flex w-full items-start gap-2 rounded-lg p-2 text-left hover:bg-slate-50">
              <FileSpreadsheet className="mt-0.5 h-4 w-4 text-emerald-600" />
              <span className="text-sm font-medium">{o.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function KpiRow({ report: r, loading }: { report: MonthReport; loading: boolean }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <MetricCard
        loading={loading}
        label="Performance index"
        value={<>{r.pi.score.toFixed(0)}<span className="text-base font-normal text-slate-400">/100</span></>}
        sub={<Delta value={r.prevPi ? r.pi.score - r.prevPi.score : null} goodWhenDown={false} suffix=" pts" />}
        tone="primary"
        info={
          <div className="space-y-1">
            <div>60% risk — (warnings + 5×critical) per 100 monitored h: {r.pi.risk.toFixed(0)}</div>
            <div>20% critical acknowledged ≤ 15 min: {r.pi.responsiveness.toFixed(0)}%</div>
            <div>20% monitoring coverage: {r.pi.coverage.toFixed(1)}%</div>
          </div>
        }
      />
      <MetricCard loading={loading} label="Events" value={r.totals.total.toLocaleString('en-US')} sub={<Delta value={change(r.totals.total, r.totals.prevTotal)} />} />
      <MetricCard loading={loading} label="Warning" value={r.totals.warning.toLocaleString('en-US')} sub={<Delta value={change(r.totals.warning, r.totals.prevWarning)} />} tone="warning" />
      <MetricCard loading={loading} label="Critical" value={r.totals.critical.toLocaleString('en-US')} sub={<Delta value={change(r.totals.critical, r.totals.prevCritical)} />} tone="critical" />
      <MetricCard
        loading={loading}
        label="Events / 100 h"
        value={r.rate.toFixed(1)}
        sub={<Delta value={change(r.rate, r.prevRate)} />}
        info="Events per 100 monitored hours, compared with the previous month. Normalized so changes in camera coverage don't distort the trend."
      />
    </div>
  );
}

type TrendMode = 'counts' | 'rates' | 'exposure';
function TrendCard({ report: r, loading, className }: { report: MonthReport; loading: boolean; className?: string }) {
  const [mode, setMode] = useState<TrendMode>('counts');
  const data = r.daily.filter((d) => d.monitoredH > 0).map((d) => {
    const tot = d.normalH + d.warningH + d.criticalH;
    const label = fmtDate(d.date);
    if (mode === 'counts') return { label, normal: +d.normalH.toFixed(1), warning: +d.warningH.toFixed(1), critical: +d.criticalH.toFixed(1) };
    if (mode === 'rates') return { label, normal: tot ? +((d.normalH / tot) * 100).toFixed(1) : null, warning: d.monitoredH ? +((d.warningEvents / d.monitoredH) * 100).toFixed(2) : null, critical: d.monitoredH ? +((d.criticalEvents / d.monitoredH) * 100).toFixed(2) : null };
    return { label, warning: +d.warnExpMin.toFixed(1), critical: +d.critExpMin.toFixed(1) };
  });
  const explain = {
    counts: 'Zone-hours per day, each monitored zone-hour classified by its worst event.',
    rates: 'Green: % of monitored zone-hours that were normal (right axis). Yellow/Red: events per 100 monitored hours (left axis).',
    exposure: 'Minutes of accumulated warning / critical event duration per day.',
  }[mode];
  return (
    <Card className={className}>
      <CardHeader
        title="Risk trend"
        info={explain}
        actions={
          <Segmented<TrendMode>
            size="sm"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'counts', label: 'Counts' },
              { value: 'rates', label: 'Rates' },
              { value: 'exposure', label: 'Exposure' },
            ]}
          />
        }
      />
      <div className="h-72 px-3 pb-3">
        {loading ? (
          <Skeleton className="h-full w-full" />
        ) : (
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} interval="preserveStartEnd" minTickGap={24} />
              <YAxis yAxisId="l" tick={axis} tickLine={false} axisLine={false} />
              {mode === 'rates' && <YAxis yAxisId="r" orientation="right" domain={[50, 100]} tick={axis} tickLine={false} axisLine={false} unit="%" />}
              <Tooltip contentStyle={tooltipStyle} />
              <RLegend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
              {mode !== 'exposure' && <Line yAxisId={mode === 'rates' ? 'r' : 'l'} type="monotone" dataKey="normal" name={mode === 'rates' ? 'Normal (% of hours)' : 'Normal (zone-h)'} stroke={C.normal} strokeWidth={2} dot={false} connectNulls />}
              <Line yAxisId="l" type="monotone" dataKey="warning" name={mode === 'counts' ? 'Warning (zone-h)' : mode === 'rates' ? 'Warning /100h' : 'Warning (min)'} stroke={C.warning} strokeWidth={2} dot={false} connectNulls />
              <Line yAxisId="l" type="monotone" dataKey="critical" name={mode === 'counts' ? 'Critical (zone-h)' : mode === 'rates' ? 'Critical /100h' : 'Critical (min)'} stroke={C.critical} strokeWidth={2} dot={false} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
}

function DistributionCard({ report: r, loading, className }: { report: MonthReport; loading: boolean; className?: string }) {
  const [basis, setBasis] = useState<'time' | 'events'>('time');
  const data =
    basis === 'time'
      ? [
          { name: 'Normal', value: r.intervals.normal, color: C.normal },
          { name: 'Warning', value: r.intervals.warning, color: C.warning },
          { name: 'Critical', value: r.intervals.critical, color: C.critical },
          { name: 'Unavailable', value: r.intervals.unavailable, color: C.unavailable },
        ]
      : [
          { name: 'Warning', value: r.totals.warning, color: C.warning },
          { name: 'Critical', value: r.totals.critical, color: C.critical },
        ];
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <Card className={className}>
      <CardHeader
        title="Distribution"
        info={basis === 'time' ? `Share of ${Math.round(total).toLocaleString('en-US')} operating zone-hours.` : `Share of ${total.toLocaleString('en-US')} events.`}
        actions={<Segmented size="sm" value={basis} onChange={setBasis} options={[{ value: 'time', label: '% time' }, { value: 'events', label: '% events' }]} />}
      />
      <div className="flex flex-col items-center gap-3 p-3 sm:flex-row xl:flex-col 2xl:flex-row">
        <div className="relative h-44 w-44 shrink-0">
          {loading ? (
            <Skeleton className="h-full w-full rounded-full" />
          ) : (
            <ResponsiveContainer>
              <PieChart>
                <Pie data={data} dataKey="value" innerRadius="62%" outerRadius="100%" paddingAngle={1.5} stroke="none" isAnimationActive={false}>
                  {data.map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => (basis === 'time' ? `${Math.round(v)} zone-h` : `${v} events`)} />
              </PieChart>
            </ResponsiveContainer>
          )}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-semibold tabular-nums">{basis === 'time' ? `${Math.round(total).toLocaleString('en-US')}` : total.toLocaleString('en-US')}</span>
            <span className="text-[11px] text-slate-500">{basis === 'time' ? 'zone-hours' : 'events'}</span>
          </div>
        </div>
        <ul className="w-full space-y-1.5">
          {data.map((d) => (
            <li key={d.name} className="flex items-center gap-2 text-sm">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} />
              <span className="flex-1 text-slate-600">{d.name}</span>
              <span className="font-medium tabular-nums">{basis === 'time' ? `${Math.round(d.value).toLocaleString('en-US')} h` : d.value.toLocaleString('en-US')}</span>
              <span className="w-12 text-right text-xs text-slate-500 tabular-nums">{total ? ((d.value / total) * 100).toFixed(1) : 0}%</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function ZonesCard({ report: r, className }: { report: MonthReport; className?: string }) {
  const drill = useDrill(r);
  const max = Math.max(...r.zones.map((z) => z.rate), 1);
  const multi = r.facilities.length > 1;
  const last = daysInMonth(r.month).slice(-1)[0];
  return (
    <Card className={className}>
      <CardHeader title="Highest-risk zones" info="Ranked by weighted events (critical × 5) per 100 monitored hours." />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] text-sm">
          <thead className="text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2 font-medium">#</th>
              <th className="px-2 py-2 font-medium">Zone</th>
              <th className="px-2 py-2 font-medium">Rate /100h</th>
              <th className="px-2 py-2 text-right font-medium">Events</th>
              <th className="px-2 py-2 font-medium">Trend</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {r.zones.slice(0, 6).map((z, i) => (
              <tr key={z.zone.id} onClick={() => drill(`/events?zone=${z.zone.id}&facility=${z.zone.facility_id}&from=${r.month}-01&to=${last}`, `${z.zone.code} ${z.zone.name}`, (e) => e.zone_id === z.zone.id)} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50">
                <td className="px-4 py-2 text-slate-400 tabular-nums">{i + 1}</td>
                <td className="px-2 py-2">
                  <div className="font-medium text-slate-800">{z.zone.code} {z.zone.name}</div>
                  {multi && <div className="text-xs text-slate-500">{z.facilityName}</div>}
                </td>
                <td className="px-2 py-2">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(z.rate / max) * 100}%` }} />
                    </div>
                    <span className="font-medium tabular-nums">{z.rate.toFixed(1)}</span>
                  </div>
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {z.events}
                  {z.critical > 0 && <span className="ml-1 text-xs text-red-600">({z.critical} crit.)</span>}
                </td>
                <td className="px-2 py-2"><Delta value={z.prevRate !== null ? change(z.rate, z.prevRate) : null} /></td>
                <td className="pr-3"><ChevronRight className="h-4 w-4 text-slate-300" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function CategoriesCard({ report: r, className }: { report: MonthReport; className?: string }) {
  const drill = useDrill(r);
  const module = useAppStore((s) => s.module);
  const [f, setF] = useState<'all' | 'safety' | 'ergonomics'>('all');
  const list = r.categories.filter((c) => f === 'all' || c.cat.module_id === f).slice(0, 6);
  const max = Math.max(...list.map((c) => c.count), 1);
  const last = daysInMonth(r.month).slice(-1)[0];
  return (
    <Card className={className}>
      <CardHeader
        title="Top detections"
        actions={module === 'all' && <Segmented size="sm" value={f} onChange={setF} options={[{ value: 'all', label: 'All' }, { value: 'safety', label: 'Safety' }, { value: 'ergonomics', label: 'Ergonomics' }]} />}
      />
      <ol className="divide-y divide-slate-100">
        {list.map((c, i) => (
          <li key={c.cat.id}>
            <button onClick={() => drill(`/events?category=${c.cat.id}&from=${r.month}-01&to=${last}`, c.cat.name, (e) => e.category_id === c.cat.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50">
              <span className="w-4 text-sm text-slate-400 tabular-nums">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-slate-800">{c.cat.name}</span>
                </span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <span className="flex h-full" style={{ width: `${(c.count / max) * 100}%` }}>
                    <span className="h-full bg-amber-400" style={{ width: `${((c.count - c.critical) / Math.max(1, c.count)) * 100}%` }} />
                    <span className="h-full bg-red-600" style={{ width: `${(c.critical / Math.max(1, c.count)) * 100}%` }} />
                  </span>
                </span>
              </span>
              <span className="text-right">
                <span className="block text-sm font-semibold tabular-nums">{c.count}</span>
              </span>
              <span className="w-16 text-right"><Delta value={change(c.rate, c.prevRate)} /></span>
            </button>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function PeakTimesCard({ report: r, className }: { report: MonthReport; className?: string }) {
  const openDrawer = useAppStore((s) => s.openDrawer);
  const [mode, setMode] = useState<'heatmap' | 'compare'>('heatmap');
  const [dow, setDow] = useState<number | 'all'>('all');
  const hours = Array.from({ length: 14 }, (_, i) => i + 6);
  const max = Math.max(1, ...r.heat.flatMap((row) => hours.map((h) => row[h].count)));
  const compare = hours.map((h) => {
    const row = r.hourly[h];
    const sel = dow === 'all' ? row.current : r.heat[dow][h].count;
    return { hour: fmtHour(h), current: sel, previous: dow === 'all' ? row.previous : undefined };
  });
  const days = dow === 'all' ? [1, 2, 3, 4, 5, 6, 0].filter((d) => hours.some((h) => r.heat[d][h].count > 0)) : [dow];
  return (
    <Card className={className}>
      <CardHeader
        title="Peak risk times"
        actions={
          <>
            <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'heatmap', label: 'Heatmap' }, { value: 'compare', label: 'vs last month' }]} />
          </>
        }
      />
      <div className="p-3">
        {mode === 'heatmap' ? (
          <div className="scroll-thin overflow-x-auto">
            <table className="border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th />
                  {hours.map((h) => (
                    <th key={h} className="w-10 font-normal text-slate-500 whitespace-nowrap tabular-nums">{fmtHour(h)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d}>
                    <td className="pr-2 text-right text-slate-500">{DOW[d]}</td>
                    {hours.map((h) => {
                      const cell = r.heat[d][h];
                      const t = cell.count / max;
                      return (
                        <td key={h}>
                          <button
                            disabled={!cell.count}
                            title={`${DOW[d]} ${fmtHour(h)}–${fmtHour(h + 1)} · ${cell.count} events`}
                            onClick={() => openDrawer({ type: 'eventList', title: `${DOW[d]}s ${fmtHour(h)}–${fmtHour(h + 1)}`, subtitle: `${fmtMonth(r.month)} · ${cell.count} events`, eventIds: [...cell.ids].reverse() })}
                            className="flex h-8 w-10 items-center justify-center rounded text-[11px] font-medium tabular-nums transition hover:ring-2 hover:ring-indigo-400 disabled:cursor-default disabled:hover:ring-0"
                            style={{ background: cell.count ? `rgba(234, 88, 12, ${0.08 + t * 0.85})` : '#f8fafc', color: t > 0.5 ? 'white' : '#334155' }}
                          >
                            {cell.count || ''}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={compare} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="hour" tick={axis} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
                <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#f8fafc' }} />
                <RLegend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="current" name={`${fmtMonth(r.month, true)}${dow !== 'all' ? ` · ${DOW[dow]}` : ''}`} fill={C.primary} radius={[3, 3, 0, 0]} />
                {dow === 'all' && <Bar dataKey="previous" name={fmtMonth(r.prevMonth, true)} fill={C.prev} radius={[3, 3, 0, 0]} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </Card>
  );
}

function FacilityComparison({ report: r }: { report: MonthReport }) {
  const setFacility = useAppStore((s) => s.setFacility);
  return (
    <Card className="mb-4">
      <CardHeader title="Facilities" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              {['Facility', 'Index', 'Events', 'Critical', 'Rate /100h', 'Coverage', 'Trend'].map((h) => (
                <th key={h} className="px-4 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r.facilities.map((f) => (
              <tr key={f.facility.id} onClick={() => setFacility(f.facility.id)} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50">
                <td className="px-4 py-2.5 font-medium text-slate-800">{f.facility.name}</td>
                <td className="px-4 py-2.5 font-semibold tabular-nums">{f.score.toFixed(0)}</td>
                <td className="px-4 py-2.5 tabular-nums">{f.total}</td>
                <td className="px-4 py-2.5 text-red-700 tabular-nums">{f.critical}</td>
                <td className="px-4 py-2.5 tabular-nums">{f.rate.toFixed(1)}</td>
                <td className={cn('px-4 py-2.5 tabular-nums', f.availability < 95 && 'text-amber-700')}>{f.availability.toFixed(1)}%</td>
                <td className="px-4 py-2.5"><Delta value={f.change} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function ErgonomicsSection({ report: r }: { report: MonthReport }) {
  const e = r.ergonomics;
  const trend = r.daily.filter((d) => d.monitoredH > 0).map((d) => ({ label: fmtDate(d.date), warning: +d.warnExpMin.toFixed(1), critical: +d.critExpMin.toFixed(1) }));
  return (
    <section className="mb-4">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
        Ergonomics
      </h2>
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Exposure duration" value={fmtMinutes(e.exposureMin)} sub={<Delta value={change(e.exposureMin, e.prevExposureMin)} />} tone="warning" info="Accumulated time in at-risk postures and movements." />
        <MetricCard label="Exposure / monitored hour" value={`${e.perHour.toFixed(2)} min`} tone="primary" />
        <MetricCard label="Repetition rate" value={<>{e.repFreq.toFixed(1)}<span className="text-base font-normal text-slate-400"> reps/min</span></>} />
        <MetricCard label="Critical exposure" value={fmtMinutes(e.critMin)} tone="critical" />
      </div>
      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-5">
          <CardHeader title="Exposure by category" />
          <div className="h-60 px-3 pb-3">
            <ResponsiveContainer>
              <BarChart data={e.byCategory.map((c) => ({ name: c.name.replace(' exposure', ''), minutes: +c.minutes.toFixed(0) }))} layout="vertical" margin={{ left: 8, right: 16 }}>
                <XAxis type="number" tick={axis} tickLine={false} axisLine={false} unit=" min" />
                <YAxis type="category" dataKey="name" tick={axis} tickLine={false} axisLine={false} width={130} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v} min`} cursor={{ fill: '#f8fafc' }} />
                <Bar dataKey="minutes" fill="#0d9488" radius={[0, 3, 3, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="xl:col-span-7">
          <CardHeader title="Exposure trend" />
          <div className="h-60 px-3 pb-3">
            <ResponsiveContainer>
              <AreaChart data={trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} minTickGap={24} />
                <YAxis tick={axis} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="warning" stackId="1" name="Warning (min)" stroke={C.warning} fill={C.warning} fillOpacity={0.3} />
                <Area type="monotone" dataKey="critical" stackId="1" name="Critical (min)" stroke={C.critical} fill={C.critical} fillOpacity={0.35} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </section>
  );
}

function SafetySection({ report: r }: { report: MonthReport }) {
  const s = r.safety;
  const groups = [
    { name: 'Vehicle & pedestrian', value: s.vehicle },
    { name: 'Falls & slips', value: s.falls },
    { name: 'Machinery & restricted', value: s.hazardous },
    { name: 'PPE violations', value: r.categories.find((c) => c.cat.id === 's-ppe')?.count ?? 0 },
  ];
  return (
    <section className="mb-4">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
        Safety
      </h2>
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Critical incidents" value={s.criticalIncidents} tone="critical" />
        <MetricCard label="Near misses" value={s.nearMiss} tone="warning" />
        <MetricCard label="PPE compliance" value={s.ppeCompliance !== null ? `${s.ppeCompliance.toFixed(1)}%` : '—'} tone="normal" info="1 − PPE violations ÷ sampled PPE checks (simulated)." />
        <MetricCard label="Median time to acknowledge" value={`${s.medianAck.toFixed(0)} min`} tone="primary" />
      </div>
      <Card>
        <CardHeader title="Events by hazard type" />
        <div className="h-56 px-3 pb-3">
          <ResponsiveContainer>
            <BarChart data={groups} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" tick={axis} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
              <YAxis tick={axis} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#f8fafc' }} />
              <Bar dataKey="value" name="Events" fill="#2563eb" radius={[3, 3, 0, 0]} barSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </section>
  );
}
