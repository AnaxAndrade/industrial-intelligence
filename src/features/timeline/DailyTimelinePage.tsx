import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Download, CalendarX2, Building2, MapPin, X, CheckCircle2, AlertTriangle, AlertOctagon, CircleSlash, Clock4, ListChecks, Info } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { useEvents, useNow, useSimulatedLoading } from '@/hooks/useData';
import { FACILITIES, FACILITY_BY_ID, ZONES, ZONE_BY_ID, CAMERA_BY_ID } from '@/data/facilities';
import { DATA_START, DEMO_TODAY } from '@/data/clock';
import { categoryName, moduleName } from '@/data/modules';
import { buildTimeline, dailySummary } from '@/utils/analytics';
import { addDays, fmtDateLong, fmtDuration, fmtMinutes, fmtTime, fmtTimeSec } from '@/utils/time';
import { downloadCsv } from '@/utils/csv';
import { RISK_META } from '@/utils/risk';
import { Card, CardHeader, EmptyState, MetricCard, PageHeader, Segmented, Select, Skeleton } from '@/components/common/ui';
import { DemoBadge, ModuleBadge, ReviewBadge, SeverityBadge, Confidence } from '@/components/common/Badges';
import { FacilitySelect, ModuleFilter } from '@/components/common/filters';
import { Legend } from '@/features/realtime/RealTimePage';
import { TimelineMatrix, type CellClick } from './TimelineMatrix';

export function DailyTimelinePage() {
  const facilityId = useAppStore((s) => s.facilityId);
  const setFacility = useAppStore((s) => s.setFacility);
  const module = useAppStore((s) => s.module);
  const date = useAppStore((s) => s.timelineDate);
  const setDate = useAppStore((s) => s.setTimelineDate);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const events = useEvents();
  const outages = useAppStore((s) => s.outages);
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const zoneId = params.get('zone') ?? '';
  const [intervalMin, setIntervalMin] = useState<'30' | '60'>('60');
  const [intensity, setIntensity] = useState(false);
  const [range, setRange] = useState<[number, number] | null>(null);
  const [info, setInfo] = useState<CellClick | null>(null);
  const loading = useSimulatedLoading([facilityId, date, module, zoneId]);

  // Clamp to the selected zone's facility when a zone deep-link is used
  useEffect(() => {
    const z = zoneId && ZONE_BY_ID.get(zoneId);
    if (z && facilityId !== z.facility_id) setFacility(z.facility_id);
  }, [zoneId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setRange(null);
    setInfo(null);
  }, [facilityId, date, module, zoneId, intervalMin]);

  const fac = FACILITY_BY_ID.get(facilityId);
  const outOfRange = date < DATA_START || date > DEMO_TODAY;
  // Live today: recompute once a minute (not every tick) to keep it cheap
  const nowBucket = date === DEMO_TODAY ? Math.floor(now / 30_000) * 30_000 : now;
  const tl = useMemo(
    () => (fac && !outOfRange ? buildTimeline({ facilityId: fac.id, date, intervalMin: Number(intervalMin), module, zoneId: zoneId || undefined, events, outages, now: nowBucket }) : null),
    [fac, date, intervalMin, module, zoneId, events, outages, nowBucket, outOfRange],
  );
  const summary = tl ? dailySummary(tl.rows, Number(intervalMin)) : null;
  const dayEvents = useMemo(() => (tl ? tl.rows.flatMap((r) => r.events).sort((a, b) => a.start_timestamp - b.start_timestamp) : []), [tl]);
  const listEvents = range ? dayEvents.filter((e) => e.start_timestamp < range[1] && (e.end_timestamp ?? now) >= range[0]) : dayEvents;

  const onRange = useCallback((r: [number, number] | null) => setRange(r), []);
  const exportCsv = () =>
    downloadCsv(
      `timeline_${fac?.code}_${date}_${module}.csv`,
      dayEvents.map((e) => ({
        event_id: e.id,
        facility: fac?.name,
        zone: `${ZONE_BY_ID.get(e.zone_id)?.code} ${ZONE_BY_ID.get(e.zone_id)?.name}`,
        camera: CAMERA_BY_ID.get(e.camera_id)?.camera_identifier,
        module: moduleName(e.module_id),
        category: categoryName(e.category_id),
        severity: e.severity,
        confidence: e.confidence,
        start: fmtTimeSec(e.start_timestamp),
        end: e.end_timestamp ? fmtTimeSec(e.end_timestamp) : 'ongoing',
        duration_s: e.duration_seconds,
        review_status: e.status,
      })),
    );

  const facZones = ZONES.filter((z) => z.facility_id === facilityId);

  return (
    <div>
      <PageHeader
        title="Daily Timeline"
       
        actions={
          <button className="btn-secondary" onClick={exportCsv} disabled={!dayEvents.length}>
            <Download className="h-4 w-4" /> Export
          </button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="w-full md:hidden"><FacilitySelect className="w-full" /></div>
        <div className="flex items-center gap-1">
          <button className="btn-secondary px-2" onClick={() => setDate(addDays(date, -1))} disabled={date <= DATA_START} aria-label="Previous day">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input type="date" value={date} min={DATA_START} max={DEMO_TODAY} onChange={(e) => e.target.value && setDate(e.target.value)} className="input w-[150px]" aria-label="Date" />
          <button className="btn-secondary px-2" onClick={() => setDate(addDays(date, 1))} disabled={date >= DEMO_TODAY} aria-label="Next day">
            <ChevronRight className="h-4 w-4" />
          </button>
          {date !== DEMO_TODAY && (
            <button className="btn-ghost text-xs" onClick={() => setDate(DEMO_TODAY)}>
              Today
            </button>
          )}
        </div>
        <ModuleFilter />
        {fac && (
          <Select
            label="Zone"
            icon={MapPin}
            value={zoneId}
            onChange={(v) => setParams(v ? { zone: v } : {})}
            options={[{ value: '', label: 'All zones' }, ...facZones.map((z) => ({ value: z.id, label: `${z.code} — ${z.name}` }))]}
            className="w-full sm:w-52"
          />
        )}
        <Segmented
          value={intervalMin}
          onChange={setIntervalMin}
          options={[
            { value: '30', label: '30 min' },
            { value: '60', label: '60 min' },
          ]}
        />
      </div>

      {!fac ? (
        <Card>
          <EmptyState
            icon={Building2}
            title="Select a facility"
            body="The daily timeline shows one facility at a time."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {FACILITIES.map((f) => (
                  <button key={f.id} className="btn-secondary" onClick={() => setFacility(f.id)}>
                    {f.name}
                  </button>
                ))}
              </div>
            }
          />
        </Card>
      ) : outOfRange ? (
        <Card>
          <EmptyState icon={CalendarX2} title="No historical data" body={`Demo data covers ${fmtDateLong(DATA_START)} to ${fmtDateLong(DEMO_TODAY)}.`} action={<button className="btn-primary" onClick={() => setDate(DEMO_TODAY)}>Go to today</button>} />
        </Card>
      ) : !tl!.operating ? (
        <Card>
          <EmptyState icon={CalendarX2} title="Facility not operating" body={`${fac.name} does not operate on ${fmtDateLong(date).split(',')[0]}s, so no monitoring was scheduled.`} action={<button className="btn-secondary" onClick={() => setDate(addDays(date, -1))}>Previous day</button>} />
        </Card>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
            <MetricCard loading={loading} label="Events" value={summary!.total} sub={`${summary!.zonesAffected} of ${summary!.zones} zones affected`} tone="primary" />
            <MetricCard loading={loading} label="Warning" value={summary!.warning} tone="warning" />
            <MetricCard loading={loading} label="Critical" value={summary!.critical} tone="critical" />
            <MetricCard loading={loading} label="Unavailable" value={fmtMinutes(summary!.unavailableMin)} sub={`${fmtMinutes(summary!.monitoredMin)} monitored`} tone="unavailable" />
          </div>

          <Card className="mb-4">
            <CardHeader
              title="Timeline"
              info="Hover a cell for details, click to inspect, drag across the time axis to filter the event list."
              actions={
                <>
                  {module === 'ergonomics' && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <input type="checkbox" checked={intensity} onChange={(e) => setIntensity(e.target.checked)} className="accent-indigo-600" /> Exposure intensity
                    </label>
                  )}
                  <Legend />
                </>
              }
            />
            <div className="px-3 pb-3">
              {loading ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-9 w-full" />
                  ))}
                </div>
              ) : (
                <TimelineMatrix
                  rows={tl!.rows}
                  slots={tl!.slots}
                  intervalMin={Number(intervalMin)}
                  dayStart={tl!.dayStart}
                  dayEnd={tl!.dayEnd}
                  now={now}
                  range={range}
                  onRangeChange={onRange}
                  intensity={intensity}
                  selectedCell={info ? `${info.row.zone.id}|${info.cell.start}` : undefined}
                  onZoneClick={(id) => openDrawer({ type: 'zone', id })}
                  onEventClick={(e) => openDrawer({ type: 'event', id: e.id })}
                  onCellClick={(c) => {
                    if (c.cell.events.length === 1) {
                      setInfo(null);
                      openDrawer({ type: 'event', id: c.cell.events[0].id });
                    } else if (c.cell.events.length > 1) {
                      setInfo(null);
                      openDrawer({ type: 'eventList', title: `${c.row.zone.code} ${c.row.zone.name} · ${fmtTime(c.cell.start)}–${fmtTime(c.cell.end)}`, subtitle: `${c.cell.events.length} events in this interval`, eventIds: c.cell.events.map((e) => e.id) });
                    } else setInfo(c);
                  }}
                />
              )}
              {info && (
                <div className="fade-in mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-sm">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div className="flex-1">
                    <b className="font-medium">
                      {info.row.zone.code} {info.row.zone.name} · {fmtTime(info.cell.start)}–{fmtTime(info.cell.end)}
                    </b>
                    {' — '}
                    {info.cell.state === 'unavailable'
                      ? !info.row.enabled
                        ? 'The selected module is not enabled in this zone.'
                        : `Monitoring unavailable — ${info.row.outages[0]?.reason ?? 'outage'}.`
                      : `No events. Monitored ${fmtMinutes(Math.max(0, Math.min(Number(intervalMin), (Math.min(info.cell.end, now) - info.cell.start) / 60000) - info.cell.unavailableMin))}${info.cell.exposureSec ? `; ergonomic exposure ${fmtDuration(info.cell.exposureSec)}` : ''}.`}
                  </div>
                  <button onClick={() => setInfo(null)} className="text-slate-400 hover:text-slate-600" aria-label="Close">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title={range ? `Events ${fmtTime(range[0])}–${fmtTime(range[1])} (${listEvents.length})` : `Events (${listEvents.length})`}
              actions={
                range && (
                  <button className="btn-ghost text-xs" onClick={() => setRange(null)}>
                    <X className="h-3.5 w-3.5" /> Clear range
                  </button>
                )
              }
            />
            {listEvents.length === 0 ? (
              <EmptyState icon={CheckCircle2} title="No events" />
            ) : (
              <div className="scroll-thin max-h-[420px] overflow-auto">
                <table className="w-full min-w-[600px] text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500">
                    <tr>
                      {['Time', 'Zone', 'Category', 'Severity', 'Duration', 'Status'].map((h) => (
                        <th key={h} className="px-3 py-2 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {listEvents.map((e) => (
                      <tr key={e.id} onClick={() => openDrawer({ type: 'event', id: e.id })} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{fmtTimeSec(e.start_timestamp)}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{ZONE_BY_ID.get(e.zone_id)?.code} {ZONE_BY_ID.get(e.zone_id)?.name}</td>
                        <td className="px-3 py-2">{categoryName(e.category_id)}</td>
                        <td className="px-3 py-2"><SeverityBadge severity={e.severity} size="xs" /></td>
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums">{e.end_timestamp ? fmtDuration(e.duration_seconds) : <span className="font-medium text-red-600">Ongoing</span>}</td>
                        <td className="px-3 py-2"><ReviewBadge status={e.status} size="xs" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
