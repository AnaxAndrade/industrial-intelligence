/**
 * Pure business logic: status derivation, timeline cells, daily summaries and
 * monthly reports. Every screen calls into these functions with the same
 * event set, so numbers never disagree between views.
 */
import type { Camera, Measurement, ModuleFilter, Outage, RiskEvent, RiskState, Severity, StreamStatus, Zone } from '@/types';
import { CAMERAS, FACILITIES, FACILITY_BY_ID, ZONES, ZONE_BY_ID, camerasOfZone } from '@/data/facilities';
import { CATEGORY_BY_ID, CATEGORIES } from '@/data/modules';
import { DEMO_TODAY } from '@/data/clock';
import { HOUR, MIN, addMonths, dateKey, dayOfWeek, daysInMonth, parseDateKey } from './time';
import { SEVERITY_RANK } from './risk';
import { hashString, mulberry32 } from '@/data/generator';

// ─── Basic helpers ─────────────────────────────────────────────────────────────
export const eventEnd = (e: RiskEvent, now: number) => e.end_timestamp ?? now;
export const eventDuration = (e: RiskEvent, now: number) =>
  e.end_timestamp === null ? Math.max(0, (now - e.start_timestamp) / 1000) : e.duration_seconds;
export const matchesModule = (e: { module_id: string }, m: ModuleFilter) => m === 'all' || e.module_id === m;
export const worst = (events: RiskEvent[]): Severity | null =>
  events.reduce<Severity | null>((acc, e) => (!acc || SEVERITY_RANK[e.severity] > SEVERITY_RANK[acc] ? e.severity : acc), null);

/** Binary search over events sorted by start_timestamp */
export function eventsInRange(events: RiskEvent[], from: number, to: number): RiskEvent[] {
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].start_timestamp < from) lo = mid + 1;
    else hi = mid;
  }
  const out: RiskEvent[] = [];
  for (let i = lo; i < events.length && events[i].start_timestamp < to; i++) out.push(events[i]);
  return out;
}

// ─── Outage index ──────────────────────────────────────────────────────────────
const outageCache = new WeakMap<Outage[], Map<string, Outage[]>>();
export function outageIndex(outages: Outage[]) {
  let idx = outageCache.get(outages);
  if (!idx) {
    idx = new Map();
    for (const o of outages) {
      const k = `${o.zone_id}|${o.date}`;
      (idx.get(k) ?? idx.set(k, []).get(k)!).push(o);
    }
    outageCache.set(outages, idx);
  }
  return idx;
}
export function outageMinutes(outs: Outage[] | undefined, from: number, to: number, now: number) {
  if (!outs) return 0;
  let ms = 0;
  for (const o of outs) {
    const s = Math.max(o.start, from);
    const e = Math.min(o.end ?? now, to, now);
    if (e > s) ms += e - s;
  }
  return ms / MIN;
}

// ─── Live zone status ──────────────────────────────────────────────────────────
export interface ZoneLiveStatus {
  state: RiskState;
  reason: string;
  ongoing: RiskEvent[];
  camerasOnline: number;
  camerasTotal: number;
}
export function cameraStatusOf(c: Camera, overrides: Record<string, StreamStatus>): StreamStatus {
  return overrides[c.id] ?? c.stream_status;
}
export function zoneLiveStatus(zone: Zone, ongoing: RiskEvent[], overrides: Record<string, StreamStatus>, module: ModuleFilter): ZoneLiveStatus {
  const cams = camerasOfZone(zone.id);
  const online = cams.filter((c) => cameraStatusOf(c, overrides) !== 'offline').length;
  const base = { camerasOnline: online, camerasTotal: cams.length };
  if (module !== 'all' && !zone.active_modules.includes(module))
    return { ...base, state: 'unavailable', reason: 'Module not enabled for this zone', ongoing: [] };
  if (zone.monitoring_status === 'paused') return { ...base, state: 'unavailable', reason: zone.pausedReason ?? 'Monitoring paused', ongoing: [] };
  if (online === 0) return { ...base, state: 'unavailable', reason: 'All cameras offline', ongoing: [] };
  const mine = ongoing.filter((e) => e.zone_id === zone.id && matchesModule(e, module));
  const w = worst(mine);
  return { ...base, state: w ?? 'normal', reason: w ? `${mine.length} active event${mine.length > 1 ? 's' : ''}` : 'No active risk detected', ongoing: mine };
}

export function priorityScore(e: RiskEvent) {
  const unacked = e.status === 'new' ? 2 : 0;
  const sev = e.severity === 'critical' ? 4 : 0;
  const live = e.end_timestamp === null ? 1 : 0;
  return sev + unacked + live;
}
export const sortAlerts = (list: RiskEvent[]) =>
  [...list].sort((a, b) => priorityScore(b) - priorityScore(a) || b.start_timestamp - a.start_timestamp);

// ─── Daily timeline ────────────────────────────────────────────────────────────
export type CellState = RiskState | 'future';
export interface TimelineCell {
  start: number;
  end: number;
  state: CellState;
  events: RiskEvent[];
  unavailableMin: number;
  exposureSec: number;
}
export interface TimelineRow {
  zone: Zone;
  enabled: boolean;
  cells: TimelineCell[];
  events: RiskEvent[];
  outages: Outage[];
}

export function buildTimeline(opts: {
  facilityId: string;
  date: string;
  intervalMin: number;
  module: ModuleFilter;
  zoneId?: string;
  events: RiskEvent[];
  outages: Outage[];
  now: number;
}): { rows: TimelineRow[]; slots: number[]; dayStart: number; dayEnd: number; operating: boolean } {
  const fac = FACILITY_BY_ID.get(opts.facilityId)!;
  const midnight = parseDateKey(opts.date);
  const dayStart = midnight + fac.operatingHours.start * HOUR;
  const dayEnd = midnight + fac.operatingHours.end * HOUR;
  const operating = fac.operatingDays.includes(dayOfWeek(opts.date));
  const slots: number[] = [];
  for (let t = dayStart; t < dayEnd; t += opts.intervalMin * MIN) slots.push(t);
  const oidx = outageIndex(opts.outages);
  const dayEvents = eventsInRange(opts.events, dayStart - 2 * HOUR, dayEnd).filter(
    (e) => e.facility_id === fac.id && matchesModule(e, opts.module) && eventEnd(e, opts.now) > dayStart,
  );
  const zones = ZONES.filter((z) => z.facility_id === fac.id && (!opts.zoneId || z.id === opts.zoneId));
  const rows = zones.map((zone) => {
    const enabled = opts.module === 'all' || zone.active_modules.includes(opts.module);
    const zEvents = dayEvents.filter((e) => e.zone_id === zone.id);
    const zOut = oidx.get(`${zone.id}|${opts.date}`) ?? [];
    const cells: TimelineCell[] = slots.map((s) => {
      const e = s + opts.intervalMin * MIN;
      const evs = zEvents.filter((ev) => ev.start_timestamp < e && eventEnd(ev, opts.now) >= s);
      const unavailableMin = outageMinutes(zOut, s, e, opts.now);
      let exposureSec = 0;
      for (const ev of evs) if (ev.module_id === 'ergonomics') exposureSec += (Math.min(eventEnd(ev, opts.now), e) - Math.max(ev.start_timestamp, s)) / 1000;
      let state: CellState;
      if (s >= opts.now) state = 'future';
      else if (!enabled || !operating) state = 'unavailable';
      else if (evs.length) state = worst(evs)!;
      else {
        const effective = (Math.min(e, opts.now) - s) / MIN;
        state = unavailableMin >= effective / 2 ? 'unavailable' : 'normal';
      }
      return { start: s, end: e, state, events: evs, unavailableMin, exposureSec };
    });
    return { zone, enabled, cells, events: zEvents.filter((ev) => ev.start_timestamp >= dayStart), outages: zOut };
  });
  return { rows, slots, dayStart, dayEnd, operating };
}

export function dailySummary(rows: TimelineRow[], intervalMin: number) {
  const events = rows.flatMap((r) => r.events);
  let normalIntervals = 0;
  let monitoredMin = 0;
  let unavailableMin = 0;
  for (const r of rows)
    for (const c of r.cells) {
      if (c.state === 'future') continue;
      if (c.state === 'normal') normalIntervals++;
      if (!r.enabled) continue;
      unavailableMin += c.unavailableMin;
      monitoredMin += Math.max(0, intervalMin - c.unavailableMin);
    }
  const warning = events.filter((e) => e.severity === 'warning').length;
  const critical = events.filter((e) => e.severity === 'critical').length;
  const zonesAffected = rows.filter((r) => r.events.length > 0).length;
  const ergoExposureSec = rows.reduce((s, r) => s + r.cells.reduce((a, c) => a + c.exposureSec, 0), 0);
  return { total: events.length, warning, critical, normalIntervals, monitoredMin, unavailableMin, zonesAffected, zones: rows.length, ergoExposureSec };
}

// ─── Derived measurements (continuous, per zone-hour) ──────────────────────────
export function deriveMeasurements(zone: Zone, date: string, events: RiskEvent[], now: number): Measurement[] {
  if (!zone.active_modules.includes('ergonomics')) return [];
  const fac = FACILITY_BY_ID.get(zone.facility_id)!;
  const midnight = parseDateKey(date);
  const r = mulberry32(hashString(`m|${zone.id}|${date}`));
  const zEvents = eventsInRange(events, midnight, midnight + 24 * HOUR).filter((e) => e.zone_id === zone.id && e.module_id === 'ergonomics');
  const baseReps = zone.profile.categories.some(([c]) => c === 'e-repetitive') ? 16 : 9;
  const out: Measurement[] = [];
  const cam = camerasOfZone(zone.id)[0];
  for (let h = fac.operatingHours.start; h < fac.operatingHours.end; h++) {
    const s = midnight + h * HOUR;
    if (s >= now) break;
    const e = s + HOUR;
    let exp = 0;
    let crit = false;
    for (const ev of zEvents) {
      const ov = Math.min(eventEnd(ev, now), e) - Math.max(ev.start_timestamp, s);
      if (ov > 0) {
        exp += ov / MIN;
        if (ev.severity === 'critical') crit = true;
      }
    }
    const reps = baseReps + r() * 6 + zEvents.filter((ev) => ev.category_id === 'e-repetitive' && ev.start_timestamp >= s && ev.start_timestamp < e).length * 6;
    const base = { organization_id: 'org-1', facility_id: zone.facility_id, zone_id: zone.id, camera_id: cam.id, module_id: 'ergonomics' };
    out.push({ ...base, id: `m-${zone.id}-${date}-${h}-x`, metric_id: 'ergo_exposure', timestamp: s, value: Math.round(exp * 10) / 10, unit: 'min', risk_level: crit ? 'critical' : exp >= 8 ? 'warning' : 'normal' });
    out.push({ ...base, id: `m-${zone.id}-${date}-${h}-r`, metric_id: 'repetition_rate', timestamp: s, value: Math.round(reps * 10) / 10, unit: 'reps/min', risk_level: reps > 30 ? 'critical' : reps > 20 ? 'warning' : 'normal' });
  }
  return out;
}

// ─── Monthly report ────────────────────────────────────────────────────────────
const median = (a: number[]) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);
export const change = (cur: number, prev: number) => (prev ? ((cur - prev) / prev) * 100 : null);

export interface ZoneMonthRow {
  zone: Zone;
  facilityName: string;
  events: number;
  warning: number;
  critical: number;
  monitoredH: number;
  rate: number; // weighted events per 100 monitored hours
  rawRate: number;
  prevRate: number | null;
  exposureMin: number;
  exposurePerH: number;
}

/** Core figures for a facility set, month and module. */
function monthCore(facilityIds: string[], month: string, module: ModuleFilter, events: RiskEvent[], outages: Outage[], now: number) {
  const oidx = outageIndex(outages);
  const days = daysInMonth(month).filter((d) => d <= DEMO_TODAY);
  const from = parseDateKey(`${month}-01`);
  const to = parseDateKey(`${addMonths(month, 1)}-01`);
  const evs = eventsInRange(events, from, to).filter((e) => facilityIds.includes(e.facility_id) && matchesModule(e, module));
  const zones = ZONES.filter((z) => facilityIds.includes(z.facility_id) && (module === 'all' || z.active_modules.includes(module)));
  const byZone = new Map<string, RiskEvent[]>();
  for (const e of evs) (byZone.get(e.zone_id) ?? byZone.set(e.zone_id, []).get(e.zone_id)!).push(e);

  const daily = days.map((d) => ({ date: d, normalH: 0, warningH: 0, criticalH: 0, unavailableH: 0, monitoredH: 0, warningEvents: 0, criticalEvents: 0, warnExpMin: 0, critExpMin: 0 }));
  const dayIdx = new Map(days.map((d, i) => [d, i]));
  let operatingH = 0;
  const zoneMonitored = new Map<string, number>();

  for (const zone of zones) {
    const fac = FACILITY_BY_ID.get(zone.facility_id)!;
    const zEvents = byZone.get(zone.id) ?? [];
    let zoneMon = 0;
    for (const d of days) {
      if (!fac.operatingDays.includes(dayOfWeek(d))) continue;
      const mid = parseDateKey(d);
      const row = daily[dayIdx.get(d)!];
      const outs = oidx.get(`${zone.id}|${d}`);
      for (let h = fac.operatingHours.start; h < fac.operatingHours.end; h++) {
        const s = mid + h * HOUR;
        if (s >= now) break;
        const e = Math.min(s + HOUR, now);
        const lenH = (e - s) / HOUR;
        operatingH += lenH;
        const unav = outageMinutes(outs, s, e, now) / 60;
        const mon = Math.max(0, lenH - unav);
        zoneMon += mon;
        row.monitoredH += mon;
        const hourEvs = zEvents.filter((ev) => ev.start_timestamp >= s && ev.start_timestamp < s + HOUR);
        const w = worst(hourEvs);
        if (w === 'critical') row.criticalH += lenH;
        else if (w === 'warning') row.warningH += lenH;
        else if (unav >= lenH / 2) row.unavailableH += lenH;
        else row.normalH += lenH;
      }
    }
    zoneMonitored.set(zone.id, zoneMon);
  }
  for (const e of evs) {
    const row = daily[dayIdx.get(dateKey(e.start_timestamp))!];
    if (!row) continue;
    const m = eventDuration(e, now) / 60;
    if (e.severity === 'critical') {
      row.criticalEvents++;
      row.critExpMin += m;
    } else {
      row.warningEvents++;
      row.warnExpMin += m;
    }
  }
  const monitoredH = [...zoneMonitored.values()].reduce((a, b) => a + b, 0);
  return { evs, zones, daily, monitoredH, operatingH, zoneMonitored, byZone, days };
}

const weightedRate = (warning: number, critical: number, hours: number) => (hours ? ((warning + 5 * critical) / hours) * 100 : 0);

export function performanceIndex(core: ReturnType<typeof monthCore>, now: number) {
  const warning = core.evs.filter((e) => e.severity === 'warning').length;
  const critical = core.evs.length - warning;
  const W = weightedRate(warning, critical, core.monitoredH);
  const risk = 100 * Math.exp(-W / 100);
  const crits = core.evs.filter((e) => e.severity === 'critical');
  const timely = crits.filter((e) => {
    const ack = e.history.find((h) => h.action === 'acknowledged');
    return ack && ack.at - eventEnd(e, now) <= 15 * MIN;
  }).length;
  const responsiveness = crits.length ? pct(timely, crits.length) : 100;
  const coverage = pct(core.monitoredH, core.operatingH);
  const score = 0.6 * risk + 0.2 * responsiveness + 0.2 * coverage;
  return { score, risk, responsiveness, coverage, weightedRate: W };
}

export function buildMonthReport(opts: { facilityIds: string[]; month: string; module: ModuleFilter; events: RiskEvent[]; outages: Outage[]; now: number }) {
  const { facilityIds, month, module, events, outages, now } = opts;
  const cur = monthCore(facilityIds, month, module, events, outages, now);
  const prevMonth = addMonths(month, -1);
  const prev = monthCore(facilityIds, prevMonth, module, events, outages, now);
  const pi = performanceIndex(cur, now);
  const prevPi = prev.monitoredH ? performanceIndex(prev, now) : null;

  const count = (list: RiskEvent[], sev?: Severity) => (sev ? list.filter((e) => e.severity === sev).length : list.length);
  const warning = count(cur.evs, 'warning');
  const critical = count(cur.evs, 'critical');
  const sumH = (k: 'normalH' | 'warningH' | 'criticalH' | 'unavailableH') => cur.daily.reduce((s, d) => s + d[k], 0);
  const intervals = { normal: sumH('normalH'), warning: sumH('warningH'), critical: sumH('criticalH'), unavailable: sumH('unavailableH') };
  const rate = cur.monitoredH ? (cur.evs.length / cur.monitoredH) * 100 : 0;
  const prevRate = prev.monitoredH ? (prev.evs.length / prev.monitoredH) * 100 : 0;

  // Zones ranking (normalized by monitored hours)
  const zones: ZoneMonthRow[] = cur.zones
    .map((zone) => {
      const zEv = cur.byZone.get(zone.id) ?? [];
      const w = count(zEv, 'warning');
      const c = count(zEv, 'critical');
      const h = cur.zoneMonitored.get(zone.id) ?? 0;
      const ph = prev.zoneMonitored.get(zone.id) ?? 0;
      const pEv = prev.byZone.get(zone.id) ?? [];
      const exposureMin = zEv.filter((e) => e.module_id === 'ergonomics').reduce((s, e) => s + eventDuration(e, now) / 60, 0);
      return {
        zone,
        facilityName: FACILITY_BY_ID.get(zone.facility_id)!.shortName,
        events: zEv.length,
        warning: w,
        critical: c,
        monitoredH: h,
        rate: weightedRate(w, c, h),
        rawRate: h ? (zEv.length / h) * 100 : 0,
        prevRate: ph ? weightedRate(count(pEv, 'warning'), count(pEv, 'critical'), ph) : null,
        exposureMin,
        exposurePerH: h ? exposureMin / h : 0,
      };
    })
    .sort((a, b) => b.rate - a.rate);

  // Categories
  const categories = CATEGORIES.filter((c) => matchesModule(c, module))
    .map((cat) => {
      const n = cur.evs.filter((e) => e.category_id === cat.id).length;
      const p = prev.evs.filter((e) => e.category_id === cat.id).length;
      const crit = cur.evs.filter((e) => e.category_id === cat.id && e.severity === 'critical').length;
      return { cat, count: n, critical: crit, rate: cur.monitoredH ? (n / cur.monitoredH) * 100 : 0, prevRate: prev.monitoredH ? (p / prev.monitoredH) * 100 : 0, prevCount: p };
    })
    .filter((c) => c.count > 0 || c.prevCount > 0)
    .sort((a, b) => b.count - a.count);

  // Peak risk times: day-of-week × hour
  const heat: { count: number; ids: string[] }[][] = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ count: 0, ids: [] as string[] })));
  const hourly = Array.from({ length: 24 }, (_, h) => ({ hour: h, current: 0, previous: 0, critical: 0 }));
  for (const e of cur.evs) {
    const d = new Date(e.start_timestamp);
    const cell = heat[d.getDay()][d.getHours()];
    cell.count++;
    cell.ids.push(e.id);
    hourly[d.getHours()].current++;
    if (e.severity === 'critical') hourly[d.getHours()].critical++;
  }
  for (const e of prev.evs) hourly[new Date(e.start_timestamp).getHours()].previous++;

  // Facility comparison
  const facilities = FACILITIES.filter((f) => facilityIds.includes(f.id)).map((f) => {
    const c = monthCore([f.id], month, module, events, outages, now);
    const p = monthCore([f.id], prevMonth, module, events, outages, now);
    const w = count(c.evs, 'warning');
    const cr = count(c.evs, 'critical');
    const r = weightedRate(w, cr, c.monitoredH);
    const pr = weightedRate(count(p.evs, 'warning'), count(p.evs, 'critical'), p.monitoredH);
    const cams = CAMERAS.filter((cam) => cam.facility_id === f.id);
    return {
      facility: f,
      zones: c.zones.length,
      cameras: cams.length,
      availability: pct(c.monitoredH, c.operatingH),
      total: c.evs.length,
      warning: w,
      critical: cr,
      rate: r,
      change: change(r, pr),
      score: performanceIndex(c, now).score,
    };
  });

  // Ergonomics specifics
  const ergoEvs = cur.evs.filter((e) => e.module_id === 'ergonomics');
  const ergoHours = cur.zones.filter((z) => z.active_modules.includes('ergonomics')).reduce((s, z) => s + (cur.zoneMonitored.get(z.id) ?? 0), 0);
  const ergoExposureMin = ergoEvs.reduce((s, e) => s + eventDuration(e, now) / 60, 0);
  const prevErgoExposure = prev.evs.filter((e) => e.module_id === 'ergonomics').reduce((s, e) => s + eventDuration(e, now) / 60, 0);
  const exposureByCategory = CATEGORIES.filter((c) => c.module_id === 'ergonomics').map((c) => ({
    name: c.name,
    id: c.id,
    minutes: ergoEvs.filter((e) => e.category_id === c.id).reduce((s, e) => s + eventDuration(e, now) / 60, 0),
    count: ergoEvs.filter((e) => e.category_id === c.id).length,
  }));
  const repetitive = ergoEvs.filter((e) => e.category_id === 'e-repetitive');
  const repFreq = repetitive.length ? repetitive.reduce((s, e) => s + parseFloat(e.measurements.find((m) => m.label === 'Frequency')?.value ?? '0'), 0) / repetitive.length : 0;
  const ergonomics = {
    exposureMin: ergoExposureMin,
    prevExposureMin: prevErgoExposure,
    monitoredH: ergoHours,
    perHour: ergoHours ? ergoExposureMin / ergoHours : 0,
    byCategory: exposureByCategory.sort((a, b) => b.minutes - a.minutes),
    repetitiveEvents: repetitive.length,
    repFreq,
    warnMin: ergoEvs.filter((e) => e.severity === 'warning').reduce((s, e) => s + eventDuration(e, now) / 60, 0),
    critMin: ergoEvs.filter((e) => e.severity === 'critical').reduce((s, e) => s + eventDuration(e, now) / 60, 0),
    zones: zones.filter((z) => z.zone.active_modules.includes('ergonomics')).sort((a, b) => b.exposurePerH - a.exposurePerH),
  };

  // Safety specifics
  const safetyEvs = cur.evs.filter((e) => e.module_id === 'safety');
  const groupCount = (g: string[]) => safetyEvs.filter((e) => g.includes(CATEGORY_BY_ID.get(e.category_id)?.group ?? '')).length;
  const ppeZonesH = cur.zones.filter((z) => z.profile.categories.some(([c]) => c === 's-ppe')).reduce((s, z) => s + (cur.zoneMonitored.get(z.id) ?? 0), 0);
  const ppeViolations = safetyEvs.filter((e) => e.category_id === 's-ppe').reduce((s, e) => s + parseInt(e.measurements.find((m) => m.label === 'Workers involved')?.value ?? '1', 10), 0);
  const ppeChecks = ppeZonesH * 12;
  const ackTimes = safetyEvs
    .map((e) => {
      const a = e.history.find((h) => h.action === 'acknowledged');
      return a ? (a.at - eventEnd(e, now)) / MIN : null;
    })
    .filter((x): x is number => x !== null);
  const critAck = safetyEvs.filter((e) => e.severity === 'critical').map((e) => {
    const a = e.history.find((h) => h.action === 'acknowledged');
    return a ? (a.at - eventEnd(e, now)) / MIN : null;
  }).filter((x): x is number => x !== null);
  const repeatMap = new Map<string, number>();
  for (const e of safetyEvs.filter((x) => x.severity === 'critical' || x.status === 'confirmed')) {
    const k = `${e.zone_id}|${e.category_id}`;
    repeatMap.set(k, (repeatMap.get(k) ?? 0) + 1);
  }
  const safety = {
    criticalIncidents: safetyEvs.filter((e) => e.severity === 'critical').length,
    confirmed: safetyEvs.filter((e) => e.status === 'confirmed' || e.history.some((h) => h.action === 'confirmed')).length,
    nearMiss: safetyEvs.filter((e) => CATEGORY_BY_ID.get(e.category_id)?.nearMiss).length,
    ppeCompliance: ppeChecks ? 100 - pct(ppeViolations, ppeChecks) : null,
    ppeViolations,
    vehicle: groupCount(['vehicle']),
    falls: groupCount(['fall']),
    hazardous: groupCount(['machinery', 'restricted']),
    medianAck: median(ackTimes),
    medianCritAck: median(critAck),
    unacked: safetyEvs.filter((e) => e.status === 'new').length,
    repeats: [...repeatMap.entries()]
      .filter(([, n]) => n >= 2)
      .map(([k, n]) => {
        const [zid, cid] = k.split('|');
        return { zone: ZONE_BY_ID.get(zid)!, category: CATEGORY_BY_ID.get(cid)!, count: n };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
  };

  return {
    month,
    prevMonth,
    events: cur.evs,
    totals: { total: cur.evs.length, warning, critical, prevTotal: prev.evs.length, prevWarning: count(prev.evs, 'warning'), prevCritical: count(prev.evs, 'critical') },
    intervals,
    monitoredH: cur.monitoredH,
    prevMonitoredH: prev.monitoredH,
    operatingH: cur.operatingH,
    rate,
    prevRate,
    pi,
    prevPi,
    daily: cur.daily,
    zones,
    categories,
    heat,
    hourly,
    facilities,
    ergonomics,
    safety,
    daysCovered: cur.days.length,
  };
}
export type MonthReport = ReturnType<typeof buildMonthReport>;
