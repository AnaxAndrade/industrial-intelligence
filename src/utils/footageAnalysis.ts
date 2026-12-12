/**
 * Simulated footage-analysis engine.
 *
 * No video content is inspected. A report is seeded from the file's metadata,
 * the described work task and the analysis settings, so the same file
 * with the same settings always produces the same report. Swap `buildReport`
 * for a real inference API to make the feature live.
 */
import type {
  AnalysisFinding,
  AnalysisRating,
  AnalysisRecommendation,
  AnalysisReport,
  AnalysisSensitivity,
  ControlType,
  DetectionCategory,
  FootageAnalysis,
  FootageSource,
  ModuleId,
  RiskState,
  Severity,
} from '@/types';
import { CATEGORIES, categoryName } from '@/data/modules';
import { describeDetection, hashString, mulberry32 } from '@/data/generator';
import { fmtDuration } from './time';

type Rng = () => number;
const between = (r: Rng, a: number, b: number) => a + r() * (b - a);
const int = (r: Rng, a: number, b: number) => Math.floor(between(r, a, b + 1));
const round1 = (n: number) => Math.round(n * 10) / 10;
function weighted<T>(r: Rng, items: [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [v, w] of items) {
    x -= w;
    if (x <= 0) return v;
  }
  return items[items.length - 1][0];
}
/** Total length covered by a set of possibly overlapping intervals */
function unionLength(intervals: [number, number][]): number {
  const iv = [...intervals].sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const [s, e] of iv) {
    if (!cur || s > cur[1]) {
      if (cur) total += cur[1] - cur[0];
      cur = [s, e];
    } else cur[1] = Math.max(cur[1], e);
  }
  if (cur) total += cur[1] - cur[0];
  return total;
}

// ─── Formatting ────────────────────────────────────────────────────────────────
export function fmtClock(sec: number, withHours = false): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 || withHours ? `${h}:${p(m)}:${p(s % 60)}` : `${p(m)}:${p(s % 60)}`;
}
export const fmtBytes = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

// ─── Settings & scales ─────────────────────────────────────────────────────────
export const SENSITIVITY: Record<AnalysisSensitivity, { label: string; minConfidence: number; rate: number; hint: string }> = {
  conservative: { label: 'Conservative', minConfidence: 0.85, rate: 0.65, hint: 'Reports detections with ≥ 85% confidence. Fewer findings and fewer false positives.' },
  standard: { label: 'Standard', minConfidence: 0.7, rate: 1, hint: 'Reports detections with ≥ 70% confidence. Recommended for most footage.' },
  sensitive: { label: 'Sensitive', minConfidence: 0.6, rate: 1.4, hint: 'Reports detections with ≥ 60% confidence. Catches more near misses, with more to review.' },
};

export const RATING_META: Record<AnalysisRating, { label: string; state: RiskState; hex: string; cls: string }> = {
  low: { label: 'Low risk', state: 'normal', hex: '#10b981', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  moderate: { label: 'Moderate risk', state: 'warning', hex: '#f59e0b', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  high: { label: 'High risk', state: 'critical', hex: '#ea580c', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
  very_high: { label: 'Very high risk', state: 'critical', hex: '#dc2626', cls: 'bg-red-50 text-red-700 border-red-200' },
};
export const RATING_BANDS: { rating: AnalysisRating; from: number; to: number }[] = [
  { rating: 'low', from: 0, to: 30 },
  { rating: 'moderate', from: 30, to: 55 },
  { rating: 'high', from: 55, to: 75 },
  { rating: 'very_high', from: 75, to: 100 },
];
export const ratingFor = (score: number): AnalysisRating => RATING_BANDS.find((b) => score < b.to)?.rating ?? 'very_high';

/** Minimum overall score when at least one critical finding exists (= start of the High band) */
export const CRITICAL_FLOOR = 55;

/** Risk-score thresholds used on the footage timeline */
export const RISK_THRESHOLDS = { warning: 40, critical: 70 };

export function rebaLevel(s: number): { label: string; state: RiskState } {
  if (s <= 1) return { label: 'Negligible', state: 'normal' };
  if (s <= 3) return { label: 'Low', state: 'normal' };
  if (s <= 7) return { label: 'Medium', state: 'warning' };
  if (s <= 10) return { label: 'High', state: 'critical' };
  return { label: 'Very high', state: 'critical' };
}
export function rulaLevel(s: number): { label: string; state: RiskState } {
  if (s <= 2) return { label: 'Acceptable', state: 'normal' };
  if (s <= 4) return { label: 'Investigate further', state: 'warning' };
  if (s <= 6) return { label: 'Investigate, change soon', state: 'critical' };
  return { label: 'Change immediately', state: 'critical' };
}
export const REGION_LEVEL_LABEL: Record<RiskState, string> = { normal: 'Low', warning: 'Medium', critical: 'High', unavailable: '—' };

export const PRIORITY_META: Record<AnalysisRecommendation['priority'], { label: string; when: string; rank: number; cls: string }> = {
  immediate: { label: 'Immediate', when: 'within 24 h', rank: 0, cls: 'bg-red-50 text-red-700 ring-red-200' },
  short_term: { label: 'Short term', when: 'within 2 weeks', rank: 1, cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  planned: { label: 'Planned', when: 'next review cycle', rank: 2, cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
};

// ─── Knowledge tables ──────────────────────────────────────────────────────────
const REGIONS = ['Back / trunk', 'Neck', 'Shoulders', 'Arms & wrists', 'Legs & knees'] as const;
type Region = (typeof REGIONS)[number];

const REGION_LOAD: Record<string, Partial<Record<Region, number>>> = {
  'e-lifting': { 'Back / trunk': 1, 'Legs & knees': 0.5, 'Arms & wrists': 0.3 },
  'e-bending': { 'Back / trunk': 0.9, 'Legs & knees': 0.4, Neck: 0.3 },
  'e-awkward': { Neck: 0.8, 'Back / trunk': 0.5, Shoulders: 0.5 },
  'e-repetitive': { 'Arms & wrists': 1, Shoulders: 0.4, Neck: 0.2 },
  'e-reaching': { Shoulders: 1, 'Arms & wrists': 0.5, 'Back / trunk': 0.2 },
};
const REBA_RANGE: Record<string, Record<Severity, [number, number]>> = {
  'e-lifting': { warning: [7, 9], critical: [10, 12] },
  'e-awkward': { warning: [5, 7], critical: [8, 11] },
  'e-bending': { warning: [5, 7], critical: [8, 10] },
  'e-repetitive': { warning: [4, 6], critical: [7, 9] },
  'e-reaching': { warning: [4, 6], critical: [7, 8] },
};
const RULA_RANGE: Record<string, Record<Severity, [number, number]>> = {
  'e-repetitive': { warning: [4, 5], critical: [6, 7] },
  'e-reaching': { warning: [4, 5], critical: [6, 7] },
  'e-awkward': { warning: [3, 5], critical: [6, 7] },
  'e-lifting': { warning: [3, 4], critical: [5, 6] },
  'e-bending': { warning: [3, 4], critical: [5, 6] },
};

const RECOMMENDATIONS: Record<string, { control: ControlType; title: string; detail: string }> = {
  's-vehicle': { control: 'Engineering', title: 'Enforce forklift speed limits', detail: 'Fit speed limiters or zone-based speed control and add blue-spot warning lights at crossings and blind corners.' },
  's-forklift-ped': { control: 'Engineering', title: 'Separate pedestrians from forklift traffic', detail: 'Install guard rails along forklift lanes and gated pedestrian crossings with clear sightlines; add convex mirrors at intersections.' },
  's-ppe': { control: 'PPE', title: 'Close PPE compliance gaps', detail: 'Stock required PPE at zone entry points, post signage for the items required and add a PPE check to the pre-shift briefing.' },
  's-fall': { control: 'Engineering', title: 'Remove fall hazards', detail: 'Inspect floor surfaces and edges, install guardrails where work is at height and review first-response arrangements for lone workers.' },
  's-slip': { control: 'Administrative', title: 'Improve housekeeping on walkways', detail: 'Schedule floor cleaning, mark wet areas promptly and keep walkways clear of loose material, wrap and cables.' },
  's-restricted': { control: 'Engineering', title: 'Control access to restricted areas', detail: 'Add interlocked gates or light curtains at the exclusion boundary and re-brief who is authorized to enter.' },
  's-machinery': { control: 'Engineering', title: 'Upgrade machine guarding', detail: 'Verify interlocks and light curtains, and enforce lockout/tagout before clearing jams or making adjustments.' },
  's-lifting-equip': { control: 'Administrative', title: 'Set exclusion zones under suspended loads', detail: 'Barricade the lift area during crane and hoist operations and assign a banksman to keep people clear.' },
  'e-lifting': { control: 'Engineering', title: 'Reduce manual lifting load', detail: 'Provide lift-assist devices or vacuum lifters, keep pick heights between knuckle and shoulder height, and refresh lifting-technique training.' },
  'e-awkward': { control: 'Engineering', title: 'Redesign the workstation layout', detail: 'Adjust work height and tool placement so work stays between elbow and shoulder height without twisting or neck flexion.' },
  'e-repetitive': { control: 'Administrative', title: 'Introduce task rotation and micro-breaks', detail: 'Rotate operators between tasks every 60–90 minutes, add micro-breaks and evaluate semi-automation of the highest-frequency step.' },
  'e-bending': { control: 'Engineering', title: 'Raise work to waist height', detail: 'Use height-adjustable tables, pallet positioners or tilt tables to remove sustained trunk flexion.' },
  'e-reaching': { control: 'Engineering', title: 'Bring parts within easy reach', detail: 'Move bins and controls inside the primary reach zone (under 20 in) and use gravity-fed or angled racks.' },
};

/** Findings per minute of footage = BASE + the task's risk rate × RATE_FACTOR (riskier tasks yield more) */
const BASE_RATE_PER_MIN = 0.3;
const RATE_FACTOR = 1.5;

interface TaskProfile {
  /** Extra findings per minute, per module */
  rates: Record<ModuleId, number>;
  /** Detection category mixture weights */
  categories: Map<string, number>;
  critMult: number;
  vehicles: boolean;
  suspendedLoads: boolean;
}

/** Keywords in the work-task description that steer which risks the simulation surfaces */
const TASK_RULES: { match: RegExp; cats: [string, number][]; rates?: Partial<Record<ModuleId, number>>; crit?: number }[] = [
  { match: /forklift|reach truck|pallet (jack|truck|transport)|vehicle|traffic|dock|truck|loading|unloading/, cats: [['s-vehicle', 4], ['s-forklift-ped', 4], ['s-restricted', 1]], rates: { safety: 0.25 }, crit: 1.2 },
  { match: /crane|hoist|suspended|rigging|overhead/, cats: [['s-lifting-equip', 5], ['s-restricted', 1]], rates: { safety: 0.15 }, crit: 1.15 },
  { match: /height|scaffold|ladder|mezzanine|roof|platform/, cats: [['s-fall', 5], ['s-ppe', 1]], rates: { safety: 0.15 }, crit: 1.2 },
  { match: /weld|grind|cutting|chemical|battery|paint/, cats: [['s-ppe', 5], ['s-restricted', 2], ['s-machinery', 1]], rates: { safety: 0.15 } },
  { match: /machine|press|cnc|conveyor|saw|lathe|robot/, cats: [['s-machinery', 5], ['e-repetitive', 1]], rates: { safety: 0.12 } },
  { match: /clean|wet|spill|wash|kitchen|food/, cats: [['s-slip', 5]], rates: { safety: 0.08 } },
  { match: /lift|palleti[sz]|carry|load|handling|kitting|stack/, cats: [['e-lifting', 5], ['e-bending', 2]], rates: { ergonomics: 0.25 } },
  { match: /pick|pack|sort|assembl|line|station|repetitive|scan/, cats: [['e-repetitive', 4], ['e-reaching', 3], ['e-awkward', 2]], rates: { ergonomics: 0.25 } },
  { match: /overhead|ceiling|install|maintenance|repair|kneel|floor/, cats: [['e-awkward', 4], ['e-bending', 2]], rates: { ergonomics: 0.15 } },
];

export function taskProfile(task: string, r: Rng): TaskProfile {
  const t = task.toLowerCase();
  const categories = new Map<string, number>();
  const rates: Record<ModuleId, number> = { safety: 0.12, ergonomics: 0.15 };
  let critMult = 1;
  for (const rule of TASK_RULES) {
    if (!rule.match.test(t)) continue;
    for (const [id, w] of rule.cats) categories.set(id, (categories.get(id) ?? 0) + w);
    for (const [m, v] of Object.entries(rule.rates ?? {})) rates[m as ModuleId] += v as number;
    critMult = Math.max(critMult, rule.crit ?? 1);
  }
  // A module the task says nothing about gets a general industrial mix
  const general: [string, number][] = [['s-ppe', 3], ['s-slip', 2], ['s-machinery', 2], ['s-restricted', 1], ['e-lifting', 3], ['e-bending', 2], ['e-awkward', 2], ['e-repetitive', 1]];
  for (const prefix of ['s-', 'e-']) {
    if ([...categories.keys()].some((id) => id.startsWith(prefix))) continue;
    for (const [id, w] of general) if (id.startsWith(prefix)) categories.set(id, w);
  }
  const vehicles = (categories.get('s-vehicle') ?? 0) > 0 || r() < 0.3;
  const suspendedLoads = (categories.get('s-lifting-equip') ?? 0) > 0 || r() < 0.15;
  return { rates, categories, critMult, vehicles, suspendedLoads };
}

// ─── Report generation ─────────────────────────────────────────────────────────
export interface ReportInput {
  seed: number;
  durationSec: number;
  task: string;
  modules: ModuleId[];
  sensitivity: AnalysisSensitivity;
}

export function analysisSeed(source: Pick<FootageSource, 'fileName' | 'sizeBytes' | 'durationSec'>, task: string, modules: ModuleId[], sensitivity: AnalysisSensitivity) {
  return hashString(`${source.fileName}|${source.sizeBytes}|${Math.round(source.durationSec)}|${task.trim().toLowerCase()}|${[...modules].sort().join(',')}|${sensitivity}`);
}

export function buildReport({ seed, durationSec: D, task, modules, sensitivity }: ReportInput): AnalysisReport {
  const r = mulberry32(seed);
  const profile = taskProfile(task, r);
  const sens = SENSITIVITY[sensitivity];
  const taskCats = profile.categories;
  const vehicleWeight = CATEGORIES.filter((c) => c.group === 'vehicle').reduce((s, c) => s + (taskCats.get(c.id) ?? 0), 0);
  const vehicles = profile.vehicles ? int(r, 1, vehicleWeight > 2 ? 3 : 2) : 0;
  const suspendedLoads = profile.suspendedLoads;
  const people = int(r, 2, 6);
  const minutes = D / 60;

  // Findings
  const drafts: Omit<AnalysisFinding, 'id'>[] = [];
  for (const mod of modules) {
    const cats = CATEGORIES.filter((c) => c.module_id === mod && (c.group !== 'vehicle' || vehicles > 0) && (c.id !== 's-lifting-equip' || suspendedLoads));
    if (!cats.length) continue;
    const weights: [DetectionCategory, number][] = cats.map((c) => [c, (taskCats.get(c.id) ?? 0) + 0.2]);
    const perMin = BASE_RATE_PER_MIN + profile.rates[mod] * RATE_FACTOR;
    const expected = minutes * perMin * sens.rate * (0.7 + r() * 0.6);
    // Demo: every report surfaces reviewable findings whatever the clip length:
    // at least 3 per module (4 from 2 min of footage), and each module gets at least one critical and one warning
    const minN = D >= 120 ? 4 : 3;
    const n = D > 0 ? Math.max(minN, Math.min(14, Math.round(expected))) : 0;
    const forced: Severity[] = ['critical', 'warning'];
    for (let i = 0; i < n; i++) {
      const cat = weighted(r, weights);
      const critP = Math.min(0.9, cat.severity_configuration.criticalProbability * profile.critMult * (sensitivity === 'conservative' ? 1.1 : 0.9));
      const drawn: Severity = r() < critP ? 'critical' : 'warning';
      const severity: Severity = forced[i] ?? drawn;
      const rawDur = between(r, cat.durationRange[0], cat.durationRange[1]) * (severity === 'critical' ? 1.2 : 1);
      // Exposures are long in reality; cap them so one finding doesn't swallow the clip
      const cap = cat.kind === 'exposure' ? Math.min(D * 0.12, 90) : Math.min(D * 0.18, 60);
      const dur = Math.max(Math.min(2, D * 0.5), Math.min(rawDur, cap));
      const start = between(r, D * 0.02, Math.max(D * 0.02, D * 0.98 - dur));
      const lo = sens.minConfidence;
      const confidence = Math.round(Math.min(0.99, lo + (0.99 - lo) * Math.sqrt(r())) * 100) / 100;
      const { text, m } = describeDetection(cat, severity, r);
      const worker = `Worker ${int(r, 1, people)}`;
      drafts.push({
        module_id: mod,
        category_id: cat.id,
        severity,
        confidence,
        startSec: round1(start),
        endSec: round1(Math.min(D, start + dur)),
        subject: cat.group === 'vehicle' ? `Forklift ${int(r, 1, Math.max(1, vehicles))} · ${worker}` : worker,
        description: text,
        measurements: m,
        thumbnail: null,
        seed: Math.floor(r() * 1e9),
      });
    }
  }
  drafts.sort((a, b) => a.startSec - b.startSec);
  const findings: AnalysisFinding[] = drafts.map((f, i) => ({ ...f, id: `F-${String(i + 1).padStart(2, '0')}` }));
  const span = (fs: AnalysisFinding[]) => fs.map((f) => [f.startSec, f.endSec] as [number, number]);

  // Risk over time
  const buckets = Math.max(24, Math.min(240, Math.round(D)));
  const ramp = Math.max(1, D * 0.01);
  const noise = mulberry32(seed ^ 0x9e3779b9);
  const riskSeries = Array.from({ length: buckets + 1 }, (_, i) => {
    const t = (i / buckets) * D;
    let s = 8 + noise() * 6;
    for (const f of findings) {
      const d = t < f.startSec ? f.startSec - t : t > f.endSec ? t - f.endSec : 0;
      if (d < ramp) s += (f.severity === 'critical' ? 64 : 34) * (1 - d / ramp);
    }
    return { t: round1(t), score: Math.min(100, Math.round(s)) };
  });
  const timeAtRiskPct = D > 0 ? (unionLength(span(findings)) / D) * 100 : 0;

  // Safety assessment
  let safety: AnalysisReport['safety'] = null;
  if (modules.includes('safety')) {
    const sf = findings.filter((f) => f.module_id === 'safety');
    const ppe = sf.filter((f) => f.category_id === 's-ppe');
    const ppeCompliance = ppe.length === 0 ? int(r, 96, 100) : Math.max(52, Math.round(100 - ppe.length * between(r, 5, 9) - ppe.filter((f) => f.severity === 'critical').length * 6));
    const checks = CATEGORIES.filter((c) => c.module_id === 'safety').map((c) => {
      const hits = sf.filter((f) => f.category_id === c.id);
      const na = c.group === 'vehicle' && vehicles === 0 ? 'No vehicles observed in the footage' : c.id === 's-lifting-equip' && !suspendedLoads ? 'No suspended loads observed in the footage' : null;
      const crit = hits.filter((h) => h.severity === 'critical').length;
      return {
        category_id: c.id,
        status: hits.length ? ('fail' as const) : na ? ('na' as const) : ('pass' as const),
        violations: hits.length,
        critical: crit,
        firstAt: hits[0]?.startSec ?? null,
        note: hits.length ? `${hits.length} violation${hits.length > 1 ? 's' : ''}${crit ? ` (${crit} critical)` : ''} · first at ${fmtClock(hits[0].startSec)}` : (na ?? 'No violations detected'),
      };
    });
    safety = { ppeCompliance, checks };
  }

  // Ergonomic assessment
  let ergonomics: AnalysisReport['ergonomics'] = null;
  if (modules.includes('ergonomics')) {
    const ef = findings.filter((f) => f.module_id === 'ergonomics');
    let reba = int(r, 2, 3);
    let rula = int(r, 2, 3);
    const load = Object.fromEntries(REGIONS.map((g) => [g, 0])) as Record<Region, number>;
    const driver = {} as Record<Region, { cat: string; v: number } | undefined>;
    for (const f of ef) {
      const rr = REBA_RANGE[f.category_id];
      if (rr) reba = Math.max(reba, int(r, ...rr[f.severity]));
      const ul = RULA_RANGE[f.category_id];
      if (ul) rula = Math.max(rula, int(r, ...ul[f.severity]));
      const w = (f.severity === 'critical' ? 50 : 30) * (1 + Math.min(1, (f.endSec - f.startSec) / 120) * 0.5);
      for (const [region, k] of Object.entries(REGION_LOAD[f.category_id] ?? {}) as [Region, number][]) {
        load[region] += w * k;
        if (!driver[region] || driver[region]!.v < w * k) driver[region] = { cat: f.category_id, v: w * k };
      }
    }
    const regions = REGIONS.map((region) => {
      const score = Math.min(97, Math.round(int(r, 5, 14) + load[region]));
      const level: RiskState = score < 35 ? 'normal' : score < 65 ? 'warning' : 'critical';
      return { region, score, level, driver: driver[region] ? categoryName(driver[region]!.cat) : null };
    });
    const high = D > 0 ? Math.round((unionLength(span(ef.filter((f) => f.severity === 'critical'))) / D) * 100) : 0;
    const any = D > 0 ? (unionLength(span(ef)) / D) * 100 : 0;
    const moderate = Math.min(100 - high, Math.round(Math.max(0, any - high) + between(r, 6, 14)));
    const measure = (f: AnalysisFinding, label: string) => Number(f.measurements.find((m) => m.label === label)?.value ?? NaN);
    const lifts = ef.filter((f) => f.category_id === 'e-lifting').reduce((s, f) => s + (measure(f, 'Lifts observed') || 1), 0) + int(r, 0, Math.round(minutes * 1.5));
    const reps = ef.filter((f) => f.category_id === 'e-repetitive').map((f) => measure(f, 'Frequency')).filter((n) => isFinite(n));
    ergonomics = {
      reba,
      rula,
      regions,
      posture: { neutral: 100 - high - moderate, moderate, high },
      lifts,
      repetitionRate: reps.length ? Math.max(...reps) : int(r, 6, 14),
    };
  }

  // Overall score: finding rates per 5 min of footage (so long clips aren't penalized for length),
  // share of time at risk and peak ergonomic load. Any critical finding rates the footage at least High.
  const crit = findings.filter((f) => f.severity === 'critical').length;
  const warn = findings.length - crit;
  const per5 = Math.max(1, D / 300);
  const ergoBoost = ergonomics ? Math.max(0, ergonomics.reba - 7) * 2 : 0;
  const raw = 10 + (crit ? 24 + 8 * Math.log2(1 + crit / per5) : 0) + 11 * Math.log2(1 + warn / per5 / 2) + 0.25 * timeAtRiskPct + ergoBoost;
  const score = Math.max(crit ? CRITICAL_FLOOR : 4, Math.min(98, Math.round(raw)));
  const rating = ratingFor(score);

  // Recommendations (one per category found, prioritized)
  const byCat = new Map<string, AnalysisFinding[]>();
  for (const f of findings) byCat.set(f.category_id, [...(byCat.get(f.category_id) ?? []), f]);
  const recs: Omit<AnalysisRecommendation, 'id'>[] = [...byCat].map(([catId, fs]) => {
    const base = RECOMMENDATIONS[catId] ?? { control: 'Administrative' as const, title: `Review ${categoryName(catId).toLowerCase()}`, detail: 'Review the footage with the area supervisor and agree corrective actions.' };
    return { ...base, priority: fs.some((f) => f.severity === 'critical') ? 'immediate' : fs.length >= 2 ? 'short_term' : 'planned', category_id: catId, findingIds: fs.map((f) => f.id) };
  });
  recs.sort((a, b) => PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank || b.findingIds.length - a.findingIds.length);
  if (ergonomics && ergonomics.posture.high + ergonomics.posture.moderate > 35 && !byCat.has('e-repetitive'))
    recs.push({ priority: 'planned', control: 'Administrative', title: 'Review job rotation for this task', detail: `Workers spend ${ergonomics.posture.high + ergonomics.posture.moderate}% of the observed time in moderate- or high-risk postures. Rotate with lower-load tasks and re-assess after workstation changes.`, category_id: null, findingIds: [] });
  if (!recs.length)
    recs.push({ priority: 'planned', control: 'Administrative', title: 'Maintain current controls', detail: 'No risk situations were detected. Re-assess this task after any process, layout or staffing change, or at the next periodic review.', category_id: null, findingIds: [] });
  const recommendations = recs.map((x, i) => ({ ...x, id: `R-${i + 1}` }));

  // Executive summary
  const sevRank = (f: AnalysisFinding) => (f.severity === 'critical' ? 2 : 1);
  const top = [...findings].sort((a, b) => sevRank(b) - sevRank(a) || b.confidence - a.confidence)[0];
  const parts: string[] = [];
  if (!findings.length) parts.push(`No risk situations were detected above the ${sens.label.toLowerCase()} confidence threshold (≥ ${Math.round(sens.minConfidence * 100)}%) across ${fmtDuration(D)} of footage.`);
  else {
    parts.push(`${RATING_META[rating].label}: ${crit} critical and ${warn} warning finding${warn === 1 ? '' : 's'} across ${fmtDuration(D)} of footage, with at least one risk situation present ${Math.round(timeAtRiskPct)}% of the time.`);
    parts.push(`Most significant: ${categoryName(top.category_id)} at ${fmtClock(top.startSec)} (${top.subject}).`);
  }
  if (ergonomics) {
    const worstRegion = [...ergonomics.regions].sort((a, b) => b.score - a.score)[0];
    parts.push(`Peak REBA score ${ergonomics.reba} (${rebaLevel(ergonomics.reba).label.toLowerCase()} risk), with the highest load on the ${worstRegion.region.toLowerCase()}.`);
  }
  if (safety && safety.ppeCompliance < 90) parts.push(`PPE compliance was ${safety.ppeCompliance}%.`);

  return { score, rating, summary: parts.join(' '), people, vehicles, timeAtRiskPct, findings, riskSeries, safety, ergonomics, recommendations };
}

// ─── Processing stages (simulated) ─────────────────────────────────────────────
export interface AnalysisStage {
  key: string;
  label: string;
  detail: string;
  ms: number;
}

export function stagePlan(a: { source: FootageSource; modules: ModuleId[] }): AnalysisStage[] {
  const { source, modules } = a;
  const ergo = modules.includes('ergonomics');
  const safetyRules = CATEGORIES.filter((c) => c.module_id === 'safety').length;
  const upload = source.kind === 'upload' ? Math.round(Math.min(2600, 700 + (source.sizeBytes / 1e6) * 6)) : 500;
  const stages: AnalysisStage[] = [
    source.kind === 'upload'
      ? { key: 'upload', label: 'Uploading footage', detail: `${fmtBytes(source.sizeBytes)} · simulated, the file stays on this device`, ms: upload }
      : { key: 'upload', label: 'Loading sample clip', detail: 'Recording from the demo library', ms: upload },
    { key: 'decode', label: 'Decoding & sampling frames', detail: `${Math.round(source.durationSec * 5).toLocaleString('en-US')} frames at 5 fps`, ms: 1300 },
    { key: 'detect', label: 'Detecting people, vehicles & equipment', detail: 'Object detection and multi-person tracking', ms: 2200 },
  ];
  if (ergo) stages.push({ key: 'pose', label: 'Estimating body posture', detail: '17-point pose keypoints per tracked person', ms: 1800 });
  if (modules.includes('safety')) stages.push({ key: 'safety', label: 'Evaluating safety rules', detail: `${safetyRules} rules: PPE, proximity, guarding, access, falls`, ms: 1300 });
  if (ergo) stages.push({ key: 'ergo', label: 'Scoring ergonomic risk', detail: 'REBA / RULA scoring and exposure time', ms: 1300 });
  stages.push({ key: 'report', label: 'Compiling report', detail: 'Findings, evidence frames and recommendations', ms: 900 });
  return stages;
}

/** Index of the running stage and how far the footage has been scanned (0–1) */
export function stageProgress(stages: AnalysisStage[], elapsed: number) {
  let acc = 0;
  let index = -1;
  let scanFrom = 0;
  let scanTo = 0;
  for (let i = 0; i < stages.length; i++) {
    if (stages[i].key === 'detect') scanFrom = acc;
    if (stages[i].key === 'report') scanTo = acc;
    if (index < 0 && elapsed < acc + stages[i].ms) index = i;
    acc += stages[i].ms;
  }
  if (index < 0) index = stages.length - 1;
  const scanned = scanTo > scanFrom ? Math.min(1, Math.max(0, (elapsed - scanFrom) / (scanTo - scanFrom))) : 0;
  return { index, scanned, total: acc };
}

// ─── Building analyses ─────────────────────────────────────────────────────────
export interface NewAnalysisInput {
  title: string;
  source: FootageSource;
  task: string;
  modules: ModuleId[];
  sensitivity: AnalysisSensitivity;
}

export function buildAnalysis(input: NewAnalysisInput, meta: { id: string; createdAt: number; createdBy: string; complete?: boolean }): FootageAnalysis {
  const seed = analysisSeed(input.source, input.task, input.modules, input.sensitivity);
  const report = buildReport({ seed, durationSec: input.source.durationSec, task: input.task, modules: input.modules, sensitivity: input.sensitivity });
  const totalMs = stagePlan(input).reduce((s, x) => s + x.ms, 0);
  return {
    ...input,
    id: meta.id,
    createdAt: meta.createdAt,
    createdBy: meta.createdBy,
    status: meta.complete ? 'complete' : 'processing',
    elapsedMs: meta.complete ? totalMs : 0,
    totalMs,
    completedAt: meta.complete ? meta.createdAt + totalMs : null,
    report,
  };
}
