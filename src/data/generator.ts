/**
 * Deterministic mock-data generator. Produces the entire historical event
 * dataset and monitoring-outage intervals from a seeded PRNG so every screen
 * (live, timeline, reports, event list) derives from the same records.
 */
import type { DetectionCategory, EventMeasurement, Outage, ReviewEntry, ReviewStatus, RiskEvent, Severity, Zone } from '@/types';
import { CATEGORY_BY_ID } from './modules';
import { CAMERAS, FACILITIES, SUPERVISORS, ZONES, camerasOfZone } from './facilities';
import { DATA_START, DEMO_NOW, DEMO_TODAY } from './clock';
import { HOUR, MIN, addDays, dateKey, dayOfWeek, parseDateKey } from '@/utils/time';

// ─── PRNG ──────────────────────────────────────────────────────────────────────
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
type Rng = () => number;
const between = (r: Rng, a: number, b: number) => a + r() * (b - a);
const int = (r: Rng, a: number, b: number) => Math.floor(between(r, a, b + 1));
const pick = <T,>(r: Rng, arr: T[]): T => arr[Math.floor(r() * arr.length)];
function poisson(r: Rng, lambda: number): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= r();
  } while (p > L);
  return k - 1;
}
function weighted<T>(r: Rng, items: [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [v, w] of items) {
    x -= w;
    if (x <= 0) return v;
  }
  return items[items.length - 1][0];
}

// ─── Modifiers ─────────────────────────────────────────────────────────────────
const HOUR_FACTOR: Record<number, number> = { 6: 0.7, 7: 0.9, 8: 1.0, 9: 1.2, 10: 1.35, 11: 1.2, 12: 0.75, 13: 1.0, 14: 1.3, 15: 1.25, 16: 1.0, 17: 0.9, 18: 0.8, 19: 0.7 };
const DOW_FACTOR = [0.6, 1.1, 1.0, 1.0, 1.0, 1.05, 0.7];
const TREND: Record<string, Record<string, number>> = {
  'fac-a': { '2026-08': 1.15, '2026-09': 1.08, '2026-10': 1.0, '2026-11': 0.9, '2026-12': 0.88 },
  'fac-b': { '2026-08': 0.9, '2026-09': 0.95, '2026-10': 1.0, '2026-11': 1.22, '2026-12': 1.3 },
  'fac-c': { '2026-08': 1.0, '2026-09': 1.06, '2026-10': 0.95, '2026-11': 1.0, '2026-12': 0.95 },
};
const ACK_SPEED: Record<string, number> = { '2026-08': 1.5, '2026-09': 1.3, '2026-10': 1.1, '2026-11': 0.85, '2026-12': 0.8 };

// ─── Descriptions & measurements ───────────────────────────────────────────────
export function describeDetection(cat: DetectionCategory, sev: Severity, r: Rng): { text: string; m: EventMeasurement[] } {
  const crit = sev === 'critical';
  switch (cat.id) {
    case 's-vehicle': {
      const speed = crit ? between(r, 12, 18) : between(r, 8, 12);
      const dist = crit ? between(r, 1.2, 3) : between(r, 3, 6);
      return { text: `Forklift travelling at an estimated ${speed.toFixed(1)} km/h ${crit ? 'through a pedestrian crossing' : 'outside the marked lane'}; nearest pedestrian ${dist.toFixed(1)} m.`, m: [{ label: 'Estimated speed', value: speed.toFixed(1), unit: 'km/h' }, { label: 'Nearest pedestrian', value: dist.toFixed(1), unit: 'm' }, { label: 'Speed limit', value: '8', unit: 'km/h' }] };
    }
    case 's-forklift-ped': {
      const dist = crit ? between(r, 0.6, 1.5) : between(r, 1.5, 3);
      return { text: `Pedestrian came within ${dist.toFixed(1)} m of a moving forklift. ${crit ? 'Operator braked sharply.' : 'No evasive action observed.'}`, m: [{ label: 'Minimum distance', value: dist.toFixed(1), unit: 'm' }, { label: 'Forklift speed', value: between(r, 5, 11).toFixed(1), unit: 'km/h' }] };
    }
    case 's-ppe': {
      const item = pick(r, ['hard hat', 'high-visibility vest', 'safety glasses', 'cut-resistant gloves', crit ? 'welding face shield' : 'hearing protection']);
      const n = int(r, 1, 2);
      return { text: `${n} worker${n > 1 ? 's' : ''} detected without ${item} in an area where it is required.`, m: [{ label: 'Missing item', value: item }, { label: 'Workers involved', value: String(n) }] };
    }
    case 's-fall': {
      const ground = crit ? between(r, 6, 30) : between(r, 1, 5);
      return { text: `Person fall detected. Worker remained on the ground for ${ground.toFixed(0)} s${crit ? '; no immediate recovery observed' : ' before recovering'}.`, m: [{ label: 'Time on ground', value: ground.toFixed(0), unit: 's' }, { label: 'Estimated fall height', value: crit ? between(r, 0.5, 2.2).toFixed(1) : '0.0', unit: 'm' }] };
    }
    case 's-slip':
      return { text: `Worker slipped or tripped ${pick(r, ['near a wet floor area', 'over loose material', 'on stairs', 'at a pallet edge'])}; balance recovered.`, m: [{ label: 'Recovery time', value: between(r, 0.5, 2.5).toFixed(1), unit: 's' }] };
    case 's-restricted': {
      const n = int(r, 1, 3);
      return { text: `${n} person${n > 1 ? 's' : ''} entered a restricted area${crit ? ' while the hazard was active' : ' without authorization'}.`, m: [{ label: 'Persons', value: String(n) }, { label: 'Dwell time', value: String(int(r, 8, 160)), unit: 's' }] };
    }
    case 's-machinery': {
      const d = crit ? between(r, 0, 0.3) : between(r, 0.3, 0.8);
      return { text: `Operator's ${pick(r, ['hand', 'arm', 'upper body'])} entered the guarding envelope ${crit ? 'while the machine was in motion' : 'near an idle machine'}.`, m: [{ label: 'Distance to hazard', value: d.toFixed(2), unit: 'm' }, { label: 'Machine state', value: crit ? 'Running' : 'Idle' }] };
    }
    case 's-lifting-equip':
      return { text: `Person ${crit ? 'beneath a suspended load' : 'inside the crane / hoist swing radius'} during a lift.`, m: [{ label: 'Estimated load', value: String(int(r, 200, 2400)), unit: 'kg' }, { label: 'Horizontal distance', value: between(r, 0.5, 5).toFixed(1), unit: 'm' }] };
    case 'e-lifting': {
      const ang = crit ? between(r, 60, 80) : between(r, 45, 60);
      const load = crit ? between(r, 15, 25) : between(r, 8, 15);
      return { text: `Lifting with ${ang.toFixed(0)}° trunk flexion and straight legs; estimated load ${load.toFixed(0)} kg.`, m: [{ label: 'Trunk flexion', value: ang.toFixed(0), unit: '°' }, { label: 'Estimated load', value: load.toFixed(0), unit: 'kg' }, { label: 'Lifts observed', value: String(int(r, 2, 9)) }] };
    }
    case 'e-awkward': {
      const p = pick(r, ['trunk twisting', 'overhead work', 'neck flexion', 'kneeling']);
      return { text: `Sustained ${p} detected at the workstation.`, m: [{ label: 'Posture', value: p }, { label: 'Joint angle', value: String(int(r, 35, 75)), unit: '°' }] };
    }
    case 'e-repetitive': {
      const reps = crit ? between(r, 30, 40) : between(r, 20, 30);
      return { text: `High-frequency repetitive upper-limb movement at ${reps.toFixed(0)} reps/min.`, m: [{ label: 'Frequency', value: reps.toFixed(0), unit: 'reps/min' }, { label: 'Cycle time', value: (60 / reps).toFixed(1), unit: 's' }] };
    }
    case 'e-bending':
      return { text: `Trunk flexion held at ${int(r, 30, 60)}° beyond the recommended duration.`, m: [{ label: 'Average flexion', value: String(int(r, 30, 60)), unit: '°' }] };
    case 'e-reaching':
      return { text: `Repeated reaching beyond ${int(r, 55, 80)} cm with shoulder elevation.`, m: [{ label: 'Reach distance', value: String(int(r, 55, 80)), unit: 'cm' }, { label: 'Shoulder elevation', value: String(int(r, 60, 110)), unit: '°' }] };
    default:
      return { text: cat.description, m: [] };
  }
}

// ─── Review status / history ───────────────────────────────────────────────────
function reviewFor(r: Rng, ev: { start: number; end: number; severity: Severity; confidence: number }, ageDays: number, month: string) {
  let status: ReviewStatus;
  const lowConf = ev.confidence < 0.8;
  if (ageDays < 1) status = weighted<ReviewStatus>(r, [['new', 5], ['acknowledged', 3], ['investigating', 1.2], ['dismissed', lowConf ? 2 : 0.4]]);
  else if (ageDays < 3) status = weighted<ReviewStatus>(r, [['new', 1.5], ['acknowledged', 3], ['investigating', 2], ['confirmed', 1], ['dismissed', lowConf ? 3 : 0.8], ['resolved', 1]]);
  else status = weighted<ReviewStatus>(r, [['new', 0.2], ['acknowledged', 0.6], ['investigating', 0.4], ['confirmed', ev.severity === 'critical' ? 3 : 1.2], ['dismissed', lowConf ? 4 : 1.2], ['resolved', 5]]);

  const history: ReviewEntry[] = [{ at: ev.start, by: 'AI detection', action: 'created' }];
  const who = pick(r, SUPERVISORS);
  if (status === 'new') return { status, history, by: null };
  const speed = ACK_SPEED[month] ?? 1;
  const ackDelay = (ev.severity === 'critical' ? between(r, 1, 18) : between(r, 4, 120)) * speed * MIN;
  const ackAt = Math.min(ev.end + ackDelay, DEMO_NOW - MIN);
  history.push({ at: ackAt, by: who, action: 'acknowledged' });
  if (status === 'acknowledged') return { status, history, by: who };
  const t2 = Math.min(ackAt + between(r, 10, 240) * MIN, DEMO_NOW - 30_000);
  if (status === 'dismissed') {
    history.push({ at: t2, by: who, action: 'dismissed', note: pick(r, ['Reflection / occlusion — not a person.', 'Authorized maintenance activity.', 'Duplicate detection from adjacent camera.', 'Worker was wearing PPE; low light.']) });
    return { status, history, by: who };
  }
  history.push({ at: t2, by: who, action: 'investigating' });
  if (status === 'investigating') return { status, history, by: who };
  const t3 = Math.min(t2 + between(r, 2, 30) * HOUR, DEMO_NOW - 20_000);
  if (status === 'confirmed' || ev.severity === 'critical') {
    history.push({ at: t3, by: who, action: 'confirmed', note: 'Confirmed after footage review with area supervisor.' });
    if (status === 'confirmed') return { status, history, by: who };
  }
  history.push({ at: Math.min(t3 + between(r, 4, 72) * HOUR, DEMO_NOW - 10_000), by: who, action: 'resolved', note: pick(r, ['Toolbox talk held with shift team.', 'Floor markings refreshed.', 'Operator retrained.', 'Workstation adjusted.', 'Corrective action logged in EHS system.']) });
  return { status: 'resolved' as ReviewStatus, history, by: who };
}

// ─── Main generation ───────────────────────────────────────────────────────────
export interface GeneratedData {
  events: RiskEvent[];
  outages: Outage[];
}

interface Draft extends Omit<RiskEvent, 'id'> {}

function makeEvent(
  r: Rng,
  zone: Zone,
  categoryId: string,
  start: number,
  opts: Partial<{ severity: Severity; confidence: number; duration: number; status: ReviewStatus; ongoing: boolean; cameraIndex: number }> = {},
): Draft {
  const cat = CATEGORY_BY_ID.get(categoryId)!;
  const cams = camerasOfZone(zone.id);
  const severity: Severity = opts.severity ?? (r() < Math.min(0.95, cat.severity_configuration.criticalProbability * zone.profile.critMult * 0.7) ? 'critical' : 'warning');
  const confidence = opts.confidence ?? Math.min(0.99, severity === 'critical' ? between(r, 0.82, 0.995) : between(r, 0.7, 0.99));
  const duration = opts.duration ?? Math.round(between(r, cat.durationRange[0], cat.durationRange[1]) * (severity === 'critical' ? 1.3 : 1));
  const end = start + duration * 1000;
  const ageDays = (DEMO_NOW - start) / (24 * HOUR);
  const month = dateKey(start).slice(0, 7);
  const rev = reviewFor(r, { start, end, severity, confidence }, ageDays, month);
  const status = opts.status ?? rev.status;
  const { text, m } = describeDetection(cat, severity, r);
  const hasEvidence = r() > 0.035;
  const seed = Math.floor(r() * 1e9);
  const camera = cams[opts.cameraIndex ?? Math.floor(r() * cams.length)];
  return {
    organization_id: 'org-1',
    facility_id: zone.facility_id,
    zone_id: zone.id,
    camera_id: camera.id,
    module_id: cat.module_id,
    category_id: categoryId,
    severity,
    confidence: Math.round(confidence * 1000) / 1000,
    status,
    start_timestamp: start,
    end_timestamp: opts.ongoing ? null : end,
    duration_seconds: duration,
    description: text,
    evidence_url: hasEvidence ? `demo://evidence/${camera.camera_identifier}/${start}.mp4` : null,
    thumbnail_url: hasEvidence ? `demo://thumb/${seed}` : null,
    reviewed_by: opts.status ? (opts.status === 'new' ? null : pick(r, SUPERVISORS)) : rev.by,
    history: opts.status ? fixedHistory(opts.status, start, end, r) : rev.history,
    measurements: m,
    seed,
  };
}

function fixedHistory(status: ReviewStatus, start: number, end: number, r: Rng): ReviewEntry[] {
  const h: ReviewEntry[] = [{ at: start, by: 'AI detection', action: 'created' }];
  if (status === 'new') return h;
  const who = pick(r, SUPERVISORS);
  h.push({ at: end + 3 * MIN, by: who, action: 'acknowledged' });
  if (status === 'investigating') h.push({ at: end + 9 * MIN, by: who, action: 'investigating', note: 'Pulling footage from adjacent cameras.' });
  if (status === 'confirmed') {
    h.push({ at: end + 6 * MIN, by: who, action: 'investigating', note: 'First aid responder dispatched.' });
    h.push({ at: end + 40 * MIN, by: who, action: 'confirmed', note: 'Confirmed incident. Worker treated on site; incident report IR-2026-1142 opened.' });
  }
  return h;
}

export function generateData(): GeneratedData {
  const drafts: Draft[] = [];
  const outages: Outage[] = [];
  const cutoff = DEMO_NOW - 2 * MIN;

  for (let date = DATA_START; date <= DEMO_TODAY; date = addDays(date, 1)) {
    const midnight = parseDateKey(date);
    const dow = dayOfWeek(date);
    const month = date.slice(0, 7);
    for (const fac of FACILITIES) {
      if (!fac.operatingDays.includes(dow)) continue;
      const opStart = midnight + fac.operatingHours.start * HOUR;
      const opEnd = midnight + fac.operatingHours.end * HOUR;
      for (const zone of ZONES.filter((zn) => zn.facility_id === fac.id)) {
        const r = mulberry32(hashString(`${zone.id}|${date}`));
        // Paused monitoring → whole day unavailable
        if (zone.monitoring_status === 'paused' && zone.pausedSince && date >= zone.pausedSince) {
          outages.push({ zone_id: zone.id, date, start: opStart, end: date === DEMO_TODAY ? null : opEnd, reason: zone.pausedReason ?? 'Monitoring paused' });
          continue;
        }
        const zoneOutages: Outage[] = [];
        if (r() < 0.06) {
          const s = opStart + Math.floor(between(r, 0, (opEnd - opStart) / MIN - 150)) * MIN;
          zoneOutages.push({ zone_id: zone.id, date, start: s, end: s + int(r, 20, 150) * MIN, reason: pick(r, ['Camera stream timeout', 'Network switch maintenance', 'Lens obstruction', 'Power cycle']) });
        }
        if (zone.id === 'fa-z1' && date === DEMO_TODAY) {
          zoneOutages.push({ zone_id: zone.id, date, start: midnight + 13 * HOUR + 50 * MIN, end: null, reason: 'Network switch failure — both cameras offline' });
        }
        outages.push(...zoneOutages.filter((o) => o.start < cutoff || o.end === null));
        const inOutage = (t: number) => zoneOutages.some((o) => t >= o.start && t < (o.end ?? Infinity));

        const dayNoise = between(r, 0.6, 1.4);
        for (const moduleId of zone.active_modules) {
          const baseRate = zone.profile.rates[moduleId] ?? 0;
          const cats = zone.profile.categories.filter(([id]) => CATEGORY_BY_ID.get(id)?.module_id === moduleId);
          if (!baseRate || !cats.length) continue;
          const ca = zone.profile.correctiveAction;
          const caFactor = ca && ca.module === moduleId && date >= ca.date ? ca.factor : 1;
          for (let h = fac.operatingHours.start; h < fac.operatingHours.end; h++) {
            const lambda = baseRate * (HOUR_FACTOR[h] ?? 1) * DOW_FACTOR[dow] * (TREND[fac.id]?.[month] ?? 1) * caFactor * dayNoise;
            const n = poisson(r, lambda);
            for (let i = 0; i < n; i++) {
              const start = midnight + h * HOUR + Math.floor(r() * 3600) * 1000;
              const catId = weighted(r, cats);
              const d = makeEvent(r, zone, catId, start);
              if (start >= cutoff || (d.end_timestamp ?? 0) >= cutoff || inOutage(start)) continue;
              drafts.push(d);
            }
          }
        }
      }
    }
  }

  // ── Featured sample events (spec §10.4) — today in Factory A ──
  const zone = (id: string) => ZONES.find((zn) => zn.id === id)!;
  const fr = mulberry32(42);
  const today = parseDateKey(DEMO_TODAY);
  const at = (h: number, m: number, s = 0) => today + h * HOUR + m * MIN + s * 1000;
  // remove generated events that would overlap featured ones in the same zone
  const featured: Draft[] = [
    makeEvent(fr, zone('fa-z5'), 's-vehicle', DEMO_NOW - 32_000, { severity: 'critical', confidence: 0.96, duration: 32, status: 'new', ongoing: true, cameraIndex: 0 }),
    makeEvent(fr, zone('fa-z2'), 'e-lifting', at(14, 12, 10), { severity: 'warning', confidence: 0.91, duration: 80, status: 'acknowledged', cameraIndex: 1 }),
    makeEvent(fr, zone('fa-z3'), 's-ppe', at(13, 41, 5), { severity: 'warning', confidence: 0.98, duration: 45, status: 'investigating', cameraIndex: 0 }),
    makeEvent(fr, zone('fa-z4'), 'e-repetitive', at(14, 5, 0), { severity: 'warning', confidence: 0.88, duration: 720, status: 'new', cameraIndex: 0 }),
    makeEvent(fr, zone('fa-z6'), 's-fall', at(11, 6, 20), { severity: 'critical', confidence: 0.97, duration: 15, status: 'confirmed', cameraIndex: 1 }),
    makeEvent(fr, zone('fa-z2'), 'e-awkward', DEMO_NOW - 140_000, { severity: 'warning', confidence: 0.86, duration: 140, status: 'new', ongoing: true, cameraIndex: 2 }),
  ];
  featured[0].live = true;
  featured[5].live = true;
  const all = [...drafts, ...featured].sort((a, b) => a.start_timestamp - b.start_timestamp);
  const events: RiskEvent[] = all.map((d, i) => ({ ...d, id: `EV-${String(10001 + i)}` }));
  return { events, outages };
}

/** Today's open camera outages also drive camera status in the live view. */
export const OFFLINE_CAMERA_IDS = new Set(CAMERAS.filter((c) => c.stream_status === 'offline').map((c) => c.id));
export { dateKey };
