import { useMemo, useState } from 'react';
import { Map as MapIcon, LayoutGrid, Cctv, Layers, CheckCircle2, AlertTriangle, AlertOctagon, CircleSlash, BellRing, ArrowRight } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { useEvents, useOngoing, useZoneStatuses } from '@/hooks/useData';
import { CAMERAS, FACILITIES, FACILITY_BY_ID, ZONES } from '@/data/facilities';
import { DEMO_TODAY } from '@/data/clock';
import { cameraStatusOf, eventsInRange, sortAlerts, type ZoneLiveStatus } from '@/utils/analytics';
import { HOUR, fmtTimeSec, parseDateKey } from '@/utils/time';
import { RISK_META } from '@/utils/risk';
import type { RiskEvent, RiskState, Zone } from '@/types';
import { Card, CardHeader, EmptyState, MetricCard, PageHeader, Segmented } from '@/components/common/ui';
import { DemoBadge, ModuleBadge, StatusBadge, StateDot } from '@/components/common/Badges';
import { FacilitySelect, ModuleFilter } from '@/components/common/filters';
import { FacilityMap } from '@/components/maps/FacilityMap';
import { EventCard } from '@/components/events/EventCard';
import { VideoPreview } from '@/components/events/VideoPreview';
import { CamStatus } from '@/components/events/GlobalDrawer';
import { cn } from '@/utils/cn';

type View = 'zones' | 'list' | 'cameras';

export function RealTimePage() {
  const facilityId = useAppStore((s) => s.facilityId);
  const module = useAppStore((s) => s.module);
  const overrides = useAppStore((s) => s.cameraStatus);
  const drawer = useAppStore((s) => s.drawer);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const lastUpdate = useAppStore((s) => s.lastUpdate);
  const running = useAppStore((s) => s.simRunning);
  const events = useEvents();
  const ongoing = useOngoing();
  const statuses = useZoneStatuses(facilityId);
  const [view, setView] = useState<View>('zones');
  const [highlight, setHighlight] = useState<RiskState | null>(null);

  const zones = ZONES.filter((z) => facilityId === 'all' || z.facility_id === facilityId);
  const cams = CAMERAS.filter((c) => facilityId === 'all' || c.facility_id === facilityId);
  const counts = { normal: 0, warning: 0, critical: 0, unavailable: 0 } as Record<RiskState, number>;
  statuses.forEach((s) => counts[s.state]++);
  const monitored = zones.length - counts.unavailable;
  const offlineCams = cams.filter((c) => cameraStatusOf(c, overrides) === 'offline').length;
  const activeCritical = ongoing.filter((e) => e.severity === 'critical' && (facilityId === 'all' || e.facility_id === facilityId) && (module === 'all' || e.module_id === module)).length;
  const pctOf = (n: number) => (monitored ? `${Math.round((n / monitored) * 100)}% of monitored` : '—');

  const top = drawer[drawer.length - 1];
  const selectedZoneId =
    top?.type === 'zone' ? top.id : top?.type === 'event' ? events.find((e) => e.id === top.id)?.zone_id : top?.type === 'camera' ? CAMERAS.find((c) => c.id === top.id)?.zone_id : undefined;
  const selectedEventId = top?.type === 'event' ? top.id : undefined;

  const toggleHL = (s: RiskState) => setHighlight((h) => (h === s ? null : s));

  return (
    <div>
      <PageHeader
        title="Real-time Monitoring"
        actions={
          <>
            <ModuleFilter />
            <Segmented<View>
              value={view}
              onChange={setView}
              options={[
                { value: 'zones', label: <><MapIcon className="h-3.5 w-3.5" /> Map</> },
                { value: 'cameras', label: <><Cctv className="h-3.5 w-3.5" /> Cameras</> },
                { value: 'list', label: <><LayoutGrid className="h-3.5 w-3.5" /> List</> },
              ]}
            />
          </>
        }
      />
      <div className="mb-3 md:hidden">
        <FacilitySelect className="w-full" />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <MetricCard label="Total Zones" value={zones.length} sub={`${monitored} monitored`} tone="primary" onClick={() => setHighlight(null)} />
        <MetricCard label="Normal" value={counts.normal} sub={pctOf(counts.normal)} tone="normal" onClick={() => toggleHL('normal')} active={highlight === 'normal'} />
        <MetricCard label="At Risk" value={counts.warning} sub={pctOf(counts.warning)} tone="warning" onClick={() => toggleHL('warning')} active={highlight === 'warning'} />
        <MetricCard label="Critical" value={counts.critical} sub={`${activeCritical} active event${activeCritical === 1 ? '' : 's'}`} tone="critical" onClick={() => toggleHL('critical')} active={highlight === 'critical'} />
        <MetricCard label="Unavailable" value={counts.unavailable} sub={`${offlineCams} cameras offline`} tone="unavailable" onClick={() => toggleHL('unavailable')} active={highlight === 'unavailable'} className="col-span-2 md:col-span-1" />
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          {facilityId === 'all' ? (
            <OrgGrid statuses={statuses} highlight={highlight} />
          ) : (
            <Card>
              <CardHeader
                title={FACILITY_BY_ID.get(facilityId)!.name} actions={<Legend />}
              />
              <div className="px-3 pb-3">
                {view === 'zones' && (
                  <div>
                    <FacilityMap
                      facility={FACILITY_BY_ID.get(facilityId)!}
                      zones={zones.filter((z) => !highlight || statuses.get(z.id)?.state === highlight)}
                      statuses={statuses}
                      selectedZoneId={selectedZoneId}
                      cameraStatus={(id) => cameraStatusOf(CAMERAS.find((c) => c.id === id)!, overrides)}
                      onZoneClick={(id) => openDrawer({ type: 'zone', id })}
                      onCameraClick={(id) => openDrawer({ type: 'camera', id })}
                    />
                  </div>
                )}
                {view === 'list' && <ZoneList zones={zones} statuses={statuses} selectedZoneId={selectedZoneId} highlight={highlight} />}
                {view === 'cameras' && <CameraGrid facilityId={facilityId} statuses={statuses} />}
              </div>
            </Card>
          )}
        </div>
        <div className="min-w-0 xl:col-span-4">
          <AlertsPanel selectedEventId={selectedEventId} />
        </div>
      </div>
    </div>
  );
}

export function Legend() {
  return (
    <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 sm:flex">
      {(['normal', 'warning', 'critical', 'unavailable'] as RiskState[]).map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
          <span className={cn('h-2.5 w-2.5 rounded-sm', s === 'unavailable' ? 'hatch border border-slate-300' : RISK_META[s].dot)} />
          {RISK_META[s].label}
        </span>
      ))}
    </div>
  );
}

function ZoneList({ zones, statuses, selectedZoneId, highlight }: { zones: Zone[]; statuses: Map<string, ZoneLiveStatus>; selectedZoneId?: string; highlight: RiskState | null }) {
  const openDrawer = useAppStore((s) => s.openDrawer);
  const list = zones.filter((z) => !highlight || statuses.get(z.id)?.state === highlight);
  if (!list.length) return <EmptyState title="No zones in this state" />;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {list.map((z) => {
        const st = statuses.get(z.id)!;
        return (
          <button
            key={z.id}
            onClick={() => openDrawer({ type: 'zone', id: z.id })}
            className={cn('flex items-start gap-3 rounded-lg border p-3 text-left transition hover:border-slate-300 hover:bg-slate-50', selectedZoneId === z.id ? 'border-indigo-300 ring-1 ring-indigo-200' : 'border-slate-200', 'border-l-4')}
            style={{ borderLeftColor: RISK_META[st.state].hex }}
          >
            <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">{z.code}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-slate-900">{z.name}</span>
              <span className="block text-xs text-slate-500">{st.reason}</span>
              <span className="mt-1.5 flex flex-wrap gap-1">
                {z.active_modules.map((m) => (
                  <ModuleBadge key={m} moduleId={m} size="xs" />
                ))}
                <span className="text-[11px] text-slate-500">
                  · {st.camerasOnline}/{st.camerasTotal} cams
                </span>
              </span>
            </span>
            <StatusBadge state={st.state} size="xs" />
          </button>
        );
      })}
    </div>
  );
}

function CameraGrid({ facilityId, statuses }: { facilityId: string; statuses: Map<string, ZoneLiveStatus> }) {
  const overrides = useAppStore((s) => s.cameraStatus);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const cams = CAMERAS.filter((c) => c.facility_id === facilityId);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cams.map((c) => {
        const s = cameraStatusOf(c, overrides);
        const zs = statuses.get(c.zone_id)!;
        const ev = zs.ongoing.find((e) => e.camera_id === c.id);
        return (
          <button key={c.id} onClick={() => openDrawer({ type: 'camera', id: c.id })} className="group rounded-lg text-left">
            <VideoPreview camera={c} mode="live" compact offline={s === 'offline'} event={ev} className={cn('ring-offset-1 group-hover:ring-2 group-hover:ring-indigo-400', ev && (ev.severity === 'critical' ? 'ring-2 ring-red-500' : 'ring-2 ring-amber-400'))} />
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-slate-800">{c.name}</span>
              <CamStatus status={s} />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <StateDot state={zs.state} /> {RISK_META[zs.state].label} zone · <span className="font-mono">{c.camera_identifier}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function OrgGrid({ statuses, highlight }: { statuses: Map<string, ZoneLiveStatus>; highlight: RiskState | null }) {
  const setFacility = useAppStore((s) => s.setFacility);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const overrides = useAppStore((s) => s.cameraStatus);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {FACILITIES.map((f) => {
        const zones = ZONES.filter((z) => z.facility_id === f.id);
        const c = { normal: 0, warning: 0, critical: 0, unavailable: 0 } as Record<RiskState, number>;
        zones.forEach((z) => c[statuses.get(z.id)!.state]++);
        return (
          <Card key={f.id}>
            <CardHeader
              title={f.name}
              actions={
                <button className="btn-ghost text-xs" onClick={() => setFacility(f.id)}>
                  Open <ArrowRight className="h-3.5 w-3.5" />
                </button>
              }
            />
            <div className="px-3 pb-3">
              <FacilityMap
                facility={f}
                zones={zones.filter((z) => !highlight || statuses.get(z.id)?.state === highlight)}
                statuses={statuses}
                showCameras={false}
                cameraStatus={(id) => cameraStatusOf(CAMERAS.find((x) => x.id === id)!, overrides)}
                onZoneClick={(id) => openDrawer({ type: 'zone', id })}
              />
            </div>
          </Card>
        );
      })}
    </div>
  );
}

type AlertFilter = 'all' | 'critical' | 'warning';

function AlertsPanel({ selectedEventId }: { selectedEventId?: string }) {
  const facilityId = useAppStore((s) => s.facilityId);
  const module = useAppStore((s) => s.module);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const events = useEvents();
  const [filter, setFilter] = useState<AlertFilter>('all');
  const showClosed = false;
  const midnight = parseDateKey(DEMO_TODAY);

  const list = useMemo(() => {
    let l: RiskEvent[] = eventsInRange(events, midnight, midnight + 24 * HOUR).filter(
      (e) => (facilityId === 'all' || e.facility_id === facilityId) && (module === 'all' || e.module_id === module),
    );
    if (!showClosed) l = l.filter((e) => e.status !== 'dismissed' && e.status !== 'resolved');
    if (filter === 'critical' || filter === 'warning') l = l.filter((e) => e.severity === filter);
    return sortAlerts(l);
  }, [events, facilityId, module, filter, showClosed, midnight]);
  const unacked = list.filter((e) => e.status === 'new').length;

  return (
    <Card className="flex max-h-[calc(100vh-7rem)] flex-col xl:sticky xl:top-[72px]">
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            Alerts
            {unacked > 0 && <span className="rounded-full bg-indigo-600 px-1.5 text-[11px] font-bold text-white">{unacked} new</span>}
          </span>
        }
      />
      <div className="px-3 pb-2">
        <Segmented<AlertFilter>
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'critical', label: 'Critical' },
            { value: 'warning', label: 'Warning' },
          ]}
        />
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
        {list.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="No alerts" />
        ) : (
          list.slice(0, 60).map((e) => <EventCard key={e.id} event={e} selected={e.id === selectedEventId} showFacility={facilityId === 'all'} onClick={() => openDrawer({ type: 'event', id: e.id })} />)
        )}
      </div>
    </Card>
  );
}
