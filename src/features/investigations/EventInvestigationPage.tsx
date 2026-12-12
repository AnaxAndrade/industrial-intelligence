import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileQuestion, CalendarRange, Cpu, MapPin, Clock3, History, Link2 } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { useEvent, useEvents, useNow } from '@/hooks/useData';
import { CAMERA_BY_ID, FACILITY_BY_ID, ZONE_BY_ID } from '@/data/facilities';
import { CATEGORY_BY_ID, MODULE_BY_ID } from '@/data/modules';
import { cameraStatusOf, eventDuration, eventEnd, eventsInRange } from '@/utils/analytics';
import { DAY, HOUR, dateKey, fmtDate, fmtDuration, fmtTime, fmtTimeSec, parseDateKey } from '@/utils/time';
import { Card, CardHeader, EmptyState, KV } from '@/components/common/ui';
import { Confidence, DemoBadge, ModuleBadge, ReviewBadge, SeverityBadge } from '@/components/common/Badges';
import { VideoPreview } from '@/components/events/VideoPreview';
import { ReviewActions } from '@/components/events/ReviewActions';
import { ReviewHistory } from '@/components/events/EventDetail';
import { EventCard } from '@/components/events/EventCard';
import { cn } from '@/utils/cn';
import { usePlan } from '@/stores/authStore';
import { hasRealtime } from '@/auth/access';

export function EventInvestigationPage() {
  const { eventId } = useParams();
  const event = useEvent(eventId);
  const events = useEvents();
  const now = useNow();
  const navigate = useNavigate();
  const live = hasRealtime(usePlan());
  const overrides = useAppStore((s) => s.cameraStatus);
  const setFacility = useAppStore((s) => s.setFacility);
  const setDate = useAppStore((s) => s.setTimelineDate);

  const ctx = useMemo(() => {
    if (!event) return null;
    const day = dateKey(event.start_timestamp);
    const mid = parseDateKey(day);
    const fac = FACILITY_BY_ID.get(event.facility_id)!;
    const dayStart = mid + fac.operatingHours.start * HOUR;
    const dayEnd = mid + fac.operatingHours.end * HOUR;
    const sameDay = eventsInRange(events, mid, mid + DAY).filter((e) => e.zone_id === event.zone_id);
    const related = eventsInRange(events, event.start_timestamp - 7 * DAY, event.start_timestamp + 7 * DAY)
      .filter((e) => e.zone_id === event.zone_id && e.id !== event.id)
      .sort((a, b) => Math.abs(a.start_timestamp - event.start_timestamp) - Math.abs(b.start_timestamp - event.start_timestamp))
      .slice(0, 8);
    const sameCat = eventsInRange(events, event.start_timestamp - 30 * DAY, event.start_timestamp + DAY).filter((e) => e.zone_id === event.zone_id && e.category_id === event.category_id).length;
    return { day, fac, dayStart, dayEnd, sameDay, related, sameCat };
  }, [event, events]);

  if (!event || !ctx) {
    return (
      <Card>
        <EmptyState icon={FileQuestion} title="Event not found" body={`No event with ID ${eventId} exists in the demo dataset.`} action={<Link to="/events" className="btn-primary">Back to events</Link>} />
      </Card>
    );
  }

  const cam = CAMERA_BY_ID.get(event.camera_id)!;
  const zone = ZONE_BY_ID.get(event.zone_id)!;
  const cat = CATEGORY_BY_ID.get(event.category_id)!;
  const ongoing = event.end_timestamp === null;
  const span = ctx.dayEnd - ctx.dayStart;
  const pos = (t: number) => `${Math.min(100, Math.max(0, ((t - ctx.dayStart) / span) * 100))}%`;
  const notes = event.history.filter((h) => h.note);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <button onClick={() => navigate(-1)} className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">{cat.name}</h1>
            <span className="font-mono text-sm text-slate-500">{event.id}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <SeverityBadge severity={event.severity} />
            <ModuleBadge moduleId={event.module_id} />
            <ReviewBadge status={event.status} />
            <span className="text-sm text-slate-500">{zone.code} {zone.name} · {ctx.fac.shortName} · {fmtDate(event.start_timestamp)} {fmtTime(event.start_timestamp)}</span>
          </div>
        </div>
        {live && (
          <button
            className="btn-secondary"
            onClick={() => {
              setFacility(event.facility_id);
              setDate(ctx.day);
              navigate(`/timeline?zone=${zone.id}`);
            }}
          >
            <CalendarRange className="h-4 w-4" /> Timeline
          </button>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <div className="min-w-0 space-y-4 xl:col-span-8">
          <Card className="p-3">
            <VideoPreview camera={cam} event={event} mode={ongoing ? 'live' : 'recorded'} offline={ongoing && cameraStatusOf(cam, overrides) === 'offline'} />
          </Card>

          <Card>
            <CardHeader title="Timeline position" />
            <div className="px-4 pt-6 pb-4">
              <div className="relative h-10 rounded-md bg-emerald-50 ring-1 ring-emerald-100">
                {ctx.sameDay.map((e) => (
                  <Link
                    key={e.id}
                    to={`/events/${e.id}`}
                    title={`${e.id} · ${CATEGORY_BY_ID.get(e.category_id)?.name} · ${fmtTime(e.start_timestamp)}`}
                    className={cn(
                      'absolute top-1.5 bottom-1.5 min-w-[4px] rounded-sm',
                      e.severity === 'critical' ? 'bg-red-600' : 'bg-amber-400',
                      e.id === event.id ? 'top-0 bottom-0 z-10 ring-2 ring-slate-900 ring-offset-1' : 'opacity-60 hover:opacity-100',
                    )}
                    style={{ left: pos(e.start_timestamp), width: `max(4px, calc(${pos(eventEnd(e, now))} - ${pos(e.start_timestamp)}))` }}
                  />
                ))}
                <span className="absolute -top-5 rounded bg-slate-900 px-1.5 text-[10px] font-semibold text-white" style={{ left: `clamp(0px, calc(${pos(event.start_timestamp)} - 18px), calc(100% - 40px))` }}>
                  {fmtTime(event.start_timestamp)}
                </span>
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-slate-400 tabular-nums">
                {Array.from({ length: 8 }, (_, i) => ctx.dayStart + (span / 7) * i).map((t) => (
                  <span key={t}>{fmtTime(t)}</span>
                ))}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Related events" />
            {ctx.related.length ? (
              <div className="grid gap-1 p-2 md:grid-cols-2">
                {ctx.related.slice(0, 6).map((e) => (
                  <EventCard key={e.id} event={e} onClick={() => navigate(`/events/${e.id}`)} />
                ))}
              </div>
            ) : (
              <EmptyState icon={Link2} title="No related events" />
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4 xl:col-span-4">
          <Card>
            <CardHeader title="Actions" />
            <div className="p-4">
              <ReviewActions event={event} />
            </div>
          </Card>
          <Card>
            <CardHeader title={<span className="inline-flex items-center gap-1.5"><Cpu className="h-4 w-4 text-slate-400" /> AI information</span>} />
            <div className="p-4">
              <dl>
                <KV k="Confidence" v={<Confidence value={event.confidence} />} />
                <KV k="Severity" v={<SeverityBadge severity={event.severity} size="xs" />} />
                </dl>
              <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-sm text-slate-700">{event.description}</p>
              {event.measurements.length > 0 && (
                <dl className="mt-2">
                  {event.measurements.map((m) => (
                    <KV key={m.label} k={m.label} v={`${m.value}${m.unit ? ' ' + m.unit : ''}`} />
                  ))}
                </dl>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title={<span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-slate-400" /> Location & time</span>} />
            <dl className="p-4 pt-2">
              <KV k="Facility" v={ctx.fac.name} />
              <KV k="Zone" v={`${zone.code} — ${zone.name}`} />
              <KV k="Camera" v={cam.camera_identifier} />
              <KV k={<span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> Start</span>} v={<span className="font-mono">{fmtTimeSec(event.start_timestamp)}</span>} />
              <KV k="End" v={ongoing ? <span className="text-red-600">Ongoing</span> : <span className="font-mono">{fmtTimeSec(event.end_timestamp!)}</span>} />
              <KV k="Duration" v={fmtDuration(eventDuration(event, now))} />
            </dl>
          </Card>
          <Card>
            <CardHeader title={<span className="inline-flex items-center gap-1.5"><History className="h-4 w-4 text-slate-400" /> Review history</span>} />
            <div className="p-4">
              <ReviewHistory event={event} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
