import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, X, CalendarRange, ListFilter, Video, Cctv, Activity } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis, Cell } from 'recharts';
import { useAppStore } from '@/stores/appStore';
import { useEvent, useEvents, useNow, useZoneStatuses, eventMap } from '@/hooks/useData';
import { CAMERA_BY_ID, FACILITY_BY_ID, ZONE_BY_ID, camerasOfZone } from '@/data/facilities';
import { cameraStatusOf, deriveMeasurements, eventsInRange, sortAlerts } from '@/utils/analytics';
import { DEMO_TODAY } from '@/data/clock';
import { HOUR, fmtRelative, fmtTime, parseDateKey } from '@/utils/time';
import { RISK_META } from '@/utils/risk';
import { EmptyState, KV } from '@/components/common/ui';
import { ModuleBadge, StatusBadge } from '@/components/common/Badges';
import { EventDetailContent, Section } from './EventDetail';
import { EventCard } from './EventCard';
import { VideoPreview } from './VideoPreview';
import { cn } from '@/utils/cn';
import type { DrawerEntry } from '@/types';
import { usePlan } from '@/stores/authStore';
import { canAccess, hasRealtime } from '@/auth/access';

export function GlobalDrawer() {
  const stack = useAppStore((s) => s.drawer);
  const close = useAppStore((s) => s.closeDrawer);
  const pop = useAppStore((s) => s.popDrawer);
  const top = stack[stack.length - 1];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  if (!top) return null;
  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-900/20 lg:hidden" onClick={close} />
      <aside
        key={stack.length + JSON.stringify(top).slice(0, 40)}
        className="slide-in no-print fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-slate-200 bg-white shadow-2xl"
        aria-label="Detail panel"
      >
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-100 px-3">
          {stack.length > 1 && (
            <button onClick={pop} className="btn-ghost px-2" aria-label="Back">
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <span className="label-xs flex-1">{drawerTitle(top)}</span>
          <button onClick={close} className="btn-ghost px-2" aria-label="Close panel">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto pb-6">
          {top.type === 'event' && <EventDrawer id={top.id} />}
          {top.type === 'zone' && <ZoneDrawer id={top.id} />}
          {top.type === 'camera' && <CameraDrawer id={top.id} />}
          {top.type === 'eventList' && <EventListDrawer entry={top} />}
        </div>
      </aside>
    </>
  );
}

function drawerTitle(e: DrawerEntry) {
  return e.type === 'event' ? 'Event detail' : e.type === 'zone' ? 'Zone detail' : e.type === 'camera' ? 'Camera detail' : 'Events';
}

function EventDrawer({ id }: { id: string }) {
  const event = useEvent(id);
  if (!event) return <EmptyState title="Event not found" body="It may have been removed by a demo reset." />;
  return <EventDetailContent event={event} />;
}

function ZoneDrawer({ id }: { id: string }) {
  const zone = ZONE_BY_ID.get(id)!;
  const fac = FACILITY_BY_ID.get(zone.facility_id)!;
  const statuses = useZoneStatuses(zone.facility_id);
  const st = statuses.get(id)!;
  const events = useEvents();
  const now = useNow();
  const module = useAppStore((s) => s.module);
  const overrides = useAppStore((s) => s.cameraStatus);
  const plan = usePlan();
  const live = hasRealtime(plan);
  const eventsAccess = canAccess(plan, '/events');
  const push = useAppStore((s) => s.pushDrawer);
  const close = useAppStore((s) => s.closeDrawer);
  const setFacility = useAppStore((s) => s.setFacility);
  const setDate = useAppStore((s) => s.setTimelineDate);
  const navigate = useNavigate();
  const cams = camerasOfZone(id);
  const midnight = parseDateKey(DEMO_TODAY);
  const today = useMemo(
    () => eventsInRange(events, midnight, midnight + 24 * HOUR).filter((e) => e.zone_id === id && (module === 'all' || e.module_id === module)),
    [events, id, module, midnight],
  );
  const recent = sortAlerts(today.filter((e) => e.end_timestamp !== null)).slice(0, 6);
  const exposure = useMemo(
    () => deriveMeasurements(zone, DEMO_TODAY, events, now).filter((m) => m.metric_id === 'ergo_exposure').map((m) => ({ h: fmtTime(m.timestamp), v: m.value, risk: m.risk_level })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [zone, events, Math.floor(now / 60000)],
  );

  return (
    <div>
      <div className="px-4 pt-1 pb-3">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-xs font-semibold text-white">{zone.code}</span>
          <h3 className="text-lg font-semibold text-slate-900">{zone.name}</h3>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          {fac.name} · {zone.floor_or_area}
        </p>
        <div className={cn('mt-3 flex items-center justify-between rounded-lg border p-2.5', RISK_META[st.state].bg, RISK_META[st.state].border)}>
          <div>
            <div className="label-xs">Current status</div>
            <div className={cn('text-sm font-medium', RISK_META[st.state].text)}>{st.reason}</div>
          </div>
          <StatusBadge state={st.state} />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {zone.active_modules.map((m) => (
            <ModuleBadge key={m} moduleId={m} size="xs" />
          ))}
          <span className="text-xs text-slate-500">
            · {st.camerasOnline}/{st.camerasTotal} cameras online
          </span>
        </div>
      </div>
      <Section title={`Active events (${st.ongoing.length})`}>
        {st.ongoing.length ? (
          <div className="-mx-1.5 space-y-1">
            {st.ongoing.map((e) => (
              <EventCard key={e.id} event={e} onClick={() => push({ type: 'event', id: e.id })} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No active events in this zone.</p>
        )}
      </Section>
      <Section title="Cameras">
        <div className="grid grid-cols-2 gap-2">
          {cams.map((c) => {
            const s = cameraStatusOf(c, overrides);
            return (
              <button key={c.id} onClick={() => push({ type: 'camera', id: c.id })} className="group text-left">
                <VideoPreview camera={c} mode="live" compact offline={s === 'offline'} event={st.ongoing.find((e) => e.camera_id === c.id)} className="ring-indigo-400 group-hover:ring-2" />
                <div className="mt-1 flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-medium text-slate-700">{c.name}</span>
                  <CamStatus status={s} />
                </div>
              </button>
            );
          })}
        </div>
      </Section>
      {exposure.length > 0 && (module === 'all' || module === 'ergonomics') && (
        <Section title="Ergonomic exposure (min/h)">
          <div className="h-28">
            <ResponsiveContainer>
              <BarChart data={exposure} margin={{ top: 4, right: 0, left: -28, bottom: 0 }}>
                <XAxis dataKey="h" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={false} interval={1} />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={false} />
                <RTooltip cursor={{ fill: '#f1f5f9' }} contentStyle={{ fontSize: 12, borderRadius: 8 }} formatter={(v: number) => [`${v} min`, 'Exposure']} />
                <Bar dataKey="v" radius={[3, 3, 0, 0]}>
                  {exposure.map((d, i) => (
                    <Cell key={i} fill={RISK_META[d.risk ?? 'normal'].hex} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>
      )}
      <Section title={`Today (${today.length})`}>
        {recent.length ? (
          <div className="-mx-1.5 space-y-1">
            {recent.map((e) => (
              <EventCard key={e.id} event={e} onClick={() => push({ type: 'event', id: e.id })} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No events recorded today{zone.monitoring_status === 'paused' ? ' — monitoring is paused' : ''}.</p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {live && (
            <button
              className="btn-secondary"
              onClick={() => {
                setFacility(zone.facility_id);
                setDate(DEMO_TODAY);
                close();
                navigate(`/timeline?zone=${zone.id}`);
              }}
            >
              <CalendarRange className="h-4 w-4" /> Timeline
            </button>
          )}
          {eventsAccess && (
            <button
              className="btn-secondary"
              onClick={() => {
                close();
                navigate(`/events?zone=${zone.id}&facility=${zone.facility_id}`);
              }}
            >
              <ListFilter className="h-4 w-4" /> All events
            </button>
          )}
        </div>
      </Section>
    </div>
  );
}

export function CamStatus({ status }: { status: 'online' | 'offline' | 'degraded' }) {
  const map = { online: ['bg-emerald-500', 'Online'], degraded: ['bg-amber-400', 'Degraded'], offline: ['bg-slate-400', 'Offline'] } as const;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-500">
      <span className={cn('h-1.5 w-1.5 rounded-full', map[status][0])} /> {map[status][1]}
    </span>
  );
}

function CameraDrawer({ id }: { id: string }) {
  const cam = CAMERA_BY_ID.get(id)!;
  const zone = ZONE_BY_ID.get(cam.zone_id)!;
  const overrides = useAppStore((s) => s.cameraStatus);
  const push = useAppStore((s) => s.pushDrawer);
  const events = useEvents();
  const now = useNow();
  const status = cameraStatusOf(cam, overrides);
  const camEvents = useMemo(() => events.filter((e) => e.camera_id === id).slice(-8).reverse(), [events, id]);
  const live = camEvents.find((e) => e.end_timestamp === null);
  return (
    <div>
      <div className="px-4 pt-1 pb-3">
        <h3 className="text-lg font-semibold text-slate-900">{cam.name}</h3>
        <p className="font-mono text-xs text-slate-500">{cam.camera_identifier}</p>
        <div className="mt-3">
          <VideoPreview camera={cam} mode="live" event={live} offline={status === 'offline'} />
        </div>
      </div>
      <Section title="Camera">
        <dl>
          <KV k="Status" v={<CamStatus status={status} />} />
          <KV k="Zone" v={<button className="text-indigo-600 hover:underline" onClick={() => push({ type: 'zone', id: zone.id })}>{zone.code} — {zone.name}</button>} />
          <KV k="Facility" v={FACILITY_BY_ID.get(cam.facility_id)!.name} />
          <KV k="Resolution" v={cam.resolution} />
          <KV k="Last seen" v={status === 'offline' ? fmtRelative(cam.last_seen_at, now) : 'Streaming now'} />
          <KV k="Modules" v={<span className="inline-flex gap-1">{cam.enabled_modules.map((m) => <ModuleBadge key={m} moduleId={m} size="xs" />)}</span>} />
        </dl>
      </Section>
      <Section title="Recent detections">
        {camEvents.length ? (
          <div className="-mx-1.5 space-y-1">
            {camEvents.map((e) => (
              <EventCard key={e.id} event={e} onClick={() => push({ type: 'event', id: e.id })} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No detections recorded.</p>
        )}
      </Section>
    </div>
  );
}

function EventListDrawer({ entry }: { entry: Extract<DrawerEntry, { type: 'eventList' }> }) {
  const events = useEvents();
  const push = useAppStore((s) => s.pushDrawer);
  const m = eventMap(events);
  const list = entry.eventIds.map((id) => m.get(id)).filter(Boolean) as NonNullable<ReturnType<typeof m.get>>[];
  return (
    <div className="px-3">
      <div className="px-1 pb-3">
        <h3 className="text-base font-semibold text-slate-900">{entry.title}</h3>
        {entry.subtitle && <p className="text-xs text-slate-500">{entry.subtitle}</p>}
      </div>
      {list.length ? (
        <div className="space-y-1">
          {list.map((e) => (
            <EventCard key={e.id} event={e} showFacility onClick={() => push({ type: 'event', id: e.id })} />
          ))}
        </div>
      ) : (
        <EmptyState title="No events" body="No warning or critical events were recorded for this selection." />
      )}
    </div>
  );
}
