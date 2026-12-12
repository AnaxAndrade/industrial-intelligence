import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, Film, X, Cpu, MapPin, Clock3, History } from 'lucide-react';
import type { RiskEvent } from '@/types';
import { CAMERA_BY_ID, FACILITY_BY_ID, ZONE_BY_ID } from '@/data/facilities';
import { CATEGORY_BY_ID, MODULE_BY_ID } from '@/data/modules';
import { useAppStore } from '@/stores/appStore';
import { useNow } from '@/hooks/useData';
import { eventDuration, cameraStatusOf } from '@/utils/analytics';
import { fmtDate, fmtDuration, fmtTimeSec, fmtDateTime } from '@/utils/time';
import { REVIEW_META } from '@/utils/risk';
import { Confidence, ModuleBadge, ReviewBadge, SeverityBadge } from '@/components/common/Badges';
import { KV } from '@/components/common/ui';
import { VideoPreview } from './VideoPreview';
import { usePlan } from '@/stores/authStore';
import { canAccess } from '@/auth/access';
import { ReviewActions } from './ReviewActions';

export function Section({ title, icon: Icon, children }: { title: string; icon?: typeof MapPin; children: React.ReactNode }) {
  return (
    <section className="border-t border-slate-100 px-4 py-3">
      <h4 className="label-xs mb-1.5 flex items-center gap-1.5">
        {Icon && <Icon className="h-3.5 w-3.5" />} {title}
      </h4>
      {children}
    </section>
  );
}

export function EventDetailContent({ event }: { event: RiskEvent }) {
  const now = useNow();
  const navigate = useNavigate();
  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const eventsAccess = canAccess(usePlan(), '/events');
  const pushDrawer = useAppStore((s) => s.pushDrawer);
  const overrides = useAppStore((s) => s.cameraStatus);
  const [footage, setFootage] = useState(false);
  const camera = CAMERA_BY_ID.get(event.camera_id)!;
  const zone = ZONE_BY_ID.get(event.zone_id)!;
  const fac = FACILITY_BY_ID.get(event.facility_id)!;
  const cat = CATEGORY_BY_ID.get(event.category_id)!;
  const ongoing = event.end_timestamp === null;

  return (
    <div>
      <div className="px-4 pt-1 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <SeverityBadge severity={event.severity} />
          <ModuleBadge moduleId={event.module_id} />
          <ReviewBadge status={event.status} />
          {ongoing && <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-xs font-semibold text-white">Ongoing</span>}
        </div>
        <h3 className="mt-2 text-lg font-semibold text-slate-900">{cat.name}</h3>
        <p className="font-mono text-xs text-slate-500">{event.id}</p>
      </div>
      <div className="px-4 pb-3">
        <VideoPreview
          camera={camera}
          event={event}
          mode={ongoing ? 'live' : 'recorded'}
          offline={ongoing && cameraStatusOf(camera, overrides) === 'offline'}
          onExpand={() => setFootage(true)}
        />
        <div className="mt-2 flex flex-wrap gap-2">
          {eventsAccess && (
            <button
              className="btn-primary"
              onClick={() => {
                closeDrawer();
                navigate(`/events/${event.id}`);
              }}
            >
              <ExternalLink className="h-4 w-4" /> Open details
            </button>
          )}
          <button className="btn-secondary" onClick={() => setFootage(true)}>
            <Film className="h-4 w-4" /> Full footage
          </button>
        </div>
      </div>
      <Section title="Actions">
        <ReviewActions event={event} />
      </Section>
      <Section title="Detection">
        <dl>
          <KV k="Confidence" v={<Confidence value={event.confidence} />} />
        </dl>
        <p className="mt-1 rounded-lg bg-slate-50 p-2.5 text-sm text-slate-700">{event.description}</p>
        {event.measurements.length > 0 && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            {event.measurements.map((m) => (
              <div key={m.label} className="rounded-lg border border-slate-100 p-2">
                <div className="text-[11px] text-slate-500">{m.label}</div>
                <div className="text-sm font-semibold text-slate-800 tabular-nums">
                  {m.value} <span className="text-xs font-normal text-slate-500">{m.unit}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
      <Section title="Location">
        <dl>
          <KV k="Facility" v={fac.name} />
          <KV
            k="Zone"
            v={
              <button className="text-indigo-600 hover:underline" onClick={() => pushDrawer({ type: 'zone', id: zone.id })}>
                {zone.code} — {zone.name}
              </button>
            }
          />
          <KV
            k="Camera"
            v={
              <button className="text-indigo-600 hover:underline" onClick={() => pushDrawer({ type: 'camera', id: camera.id })}>
                {camera.name} <span className="font-mono text-xs text-slate-500">({camera.camera_identifier})</span>
              </button>
            }
          />
        </dl>
      </Section>
      <Section title="Time">
        <dl>
          <KV k="Date" v={fmtDate(event.start_timestamp, { weekday: true, year: true })} />
          <KV k="Start" v={<span className="font-mono">{fmtTimeSec(event.start_timestamp)}</span>} />
          <KV k="End" v={ongoing ? <span className="text-red-600">Ongoing</span> : <span className="font-mono">{fmtTimeSec(event.end_timestamp!)}</span>} />
          <KV k="Duration" v={fmtDuration(eventDuration(event, now))} />
        </dl>
      </Section>
      <Section title="History">
        <ReviewHistory event={event} />
      </Section>
      {footage && <FootageModal event={event} onClose={() => setFootage(false)} />}
    </div>
  );
}

export function ReviewHistory({ event }: { event: RiskEvent }) {
  return (
    <ol className="relative ml-1.5 space-y-3 border-l border-slate-200 pl-4">
      {[...event.history].reverse().map((h, i) => (
        <li key={i} className="relative">
          <span className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-white bg-slate-300 ring-1 ring-slate-200" />
          <div className="text-sm text-slate-800">
            <span className="font-medium">{h.by}</span>{' '}
            <span className="text-slate-500">
              {h.action === 'created' ? 'detected the event' : h.action === 'note' ? 'added a note' : `set status to ${REVIEW_META[h.action].label}`}
            </span>
          </div>
          <div className="text-xs text-slate-400">{fmtDateTime(h.at)}</div>
          {h.note && <p className="mt-1 rounded-md bg-amber-50/60 px-2 py-1 text-xs text-slate-700">{h.note}</p>}
        </li>
      ))}
    </ol>
  );
}

export function FootageModal({ event, onClose }: { event: RiskEvent; onClose: () => void }) {
  const camera = CAMERA_BY_ID.get(event.camera_id)!;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/80 p-4" onClick={onClose}>
      <div className="fade-in w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between text-white">
          <div>
            <div className="text-sm font-semibold">Full footage — {camera.name}</div>
            <div className="text-xs text-slate-400">
              {event.id} · {fmtDateTime(event.start_timestamp)} · simulated recording
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-white/10" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <VideoPreview camera={camera} event={event} mode={event.end_timestamp === null ? 'live' : 'recorded'} />
      </div>
    </div>,
    document.body,
  );
}
