// ─── Core domain types ─────────────────────────────────────────────────────────
// Timestamps are epoch milliseconds (organization-local wall clock).
// Date keys are 'YYYY-MM-DD', month keys are 'YYYY-MM'.

export type ModuleId = string; // 'safety' | 'ergonomics' | future modules
export type ModuleFilter = 'all' | ModuleId;

/** Monitoring state of a zone / interval. Distinct from event severity. */
export type RiskState = 'normal' | 'warning' | 'critical' | 'unavailable';

/** Severity of an event. Never overwritten by review status. */
export type Severity = 'warning' | 'critical';

export type ReviewStatus =
  | 'new'
  | 'acknowledged'
  | 'investigating'
  | 'confirmed'
  | 'dismissed'
  | 'resolved';

export interface Organization {
  id: string;
  name: string;
  logo: string;
  timezone: string;
  subscription_plan: string;
}

export interface DecorShape {
  kind: 'rect' | 'line' | 'label' | 'circle';
  x: number;
  y: number;
  w?: number;
  h?: number;
  x2?: number;
  y2?: number;
  r?: number;
  label?: string;
  dashed?: boolean;
}

export interface Facility {
  id: string;
  organization_id: string;
  name: string;
  shortName: string;
  code: string;
  location: string;
  timezone: string;
  status: 'operational' | 'limited' | 'offline';
  description: string;
  /** Operating hours (local), e.g. 6 → 06:00 */
  operatingHours: { start: number; end: number };
  /** Days of week the facility operates (0 = Sunday) */
  operatingDays: number[];
  layout: { width: number; height: number; decor: DecorShape[] };
}

export interface Zone {
  id: string;
  facility_id: string;
  code: string;
  name: string;
  description: string;
  floor_or_area: string;
  monitoring_status: 'active' | 'paused';
  pausedSince?: string;
  pausedReason?: string;
  active_modules: ModuleId[];
  shape: { x: number; y: number; w: number; h: number };
  profile: ZoneRiskProfile;
}

export interface ZoneRiskProfile {
  /** Expected events per operating hour per module (before modifiers) */
  rates: Record<ModuleId, number>;
  /** Detection category mixture weights */
  categories: [string, number][];
  critMult: number;
  correctiveAction?: { date: string; module: ModuleId; factor: number; label: string };
}

export type StreamStatus = 'online' | 'offline' | 'degraded';

export interface Camera {
  id: string;
  zone_id: string;
  facility_id: string;
  name: string;
  camera_identifier: string;
  stream_status: StreamStatus;
  resolution: string;
  last_seen_at: number;
  enabled_modules: ModuleId[];
  position: { x: number; y: number };
  model: string;
}

export interface MetricDefinition {
  id: string;
  module_id: ModuleId;
  name: string;
  unit: string;
  kind: 'exposure' | 'rate' | 'percentage' | 'continuous' | 'state';
  description: string;
  /** Whether this metric maps to green / yellow / red */
  classification: 'risk' | 'none';
}

export interface IntelligenceModule {
  id: ModuleId;
  name: string;
  shortName: string;
  description: string;
  icon: string; // lucide icon key, resolved in UI
  enabled: boolean;
  status: 'active' | 'coming_soon';
  /** Primary data shape produced by this module */
  dataShape: ('discrete_event' | 'time_measurement' | 'state_interval' | 'continuous')[];
  supported_metrics: MetricDefinition[];
  reportViews: string[];
}

export interface DetectionCategory {
  id: string;
  module_id: ModuleId;
  name: string;
  description: string;
  kind: 'discrete' | 'exposure';
  group?: 'vehicle' | 'ppe' | 'fall' | 'machinery' | 'restricted' | 'posture' | 'repetition';
  nearMiss?: boolean;
  severity_configuration: { criticalProbability: number; criticalRule: string; warningRule: string };
  durationRange: [number, number]; // seconds
}

export interface ReviewEntry {
  at: number;
  by: string;
  action: ReviewStatus | 'created' | 'note';
  note?: string;
}

export interface EventMeasurement {
  label: string;
  value: string;
  unit?: string;
}

export interface RiskEvent {
  id: string;
  organization_id: string;
  facility_id: string;
  zone_id: string;
  camera_id: string;
  module_id: ModuleId;
  category_id: string;
  severity: Severity;
  /** 0..1 */
  confidence: number;
  status: ReviewStatus;
  start_timestamp: number;
  /** null while the event is ongoing */
  end_timestamp: number | null;
  duration_seconds: number;
  description: string;
  evidence_url: string | null;
  thumbnail_url: string | null;
  reviewed_by: string | null;
  history: ReviewEntry[];
  measurements: EventMeasurement[];
  /** Visual seed for simulated evidence frames */
  seed: number;
  live?: boolean;
}

export interface Measurement {
  id: string;
  organization_id: string;
  facility_id: string;
  zone_id: string;
  camera_id: string;
  module_id: ModuleId;
  metric_id: string;
  timestamp: number;
  value: number;
  unit: string;
  risk_level: RiskState | null;
}

export interface Outage {
  zone_id: string;
  date: string;
  start: number;
  /** null = ongoing */
  end: number | null;
  reason: string;
}

export interface AppNotification {
  id: string;
  at: number;
  title: string;
  body: string;
  severity: Severity | 'info';
  eventId?: string;
  read: boolean;
}

export type DrawerEntry =
  | { type: 'event'; id: string }
  | { type: 'zone'; id: string }
  | { type: 'camera'; id: string }
  | { type: 'eventList'; title: string; subtitle?: string; eventIds: string[] };

// ─── Footage analysis (uploaded recordings) ───────────────────────────────────

export type AnalysisSensitivity = 'conservative' | 'standard' | 'sensitive';
export type AnalysisStatus = 'processing' | 'complete';
export type AnalysisRating = 'low' | 'moderate' | 'high' | 'very_high';

export interface FootageSource {
  kind: 'upload' | 'sample';
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  durationSec: number;
  /** Duration could not be read from the file and was estimated from its size */
  durationEstimated: boolean;
  width: number | null;
  height: number | null;
  /** Object URL of the local file (uploads only; lives for the browser session) */
  objectUrl: string | null;
  /** Whether this browser can decode the file for playback and frame capture */
  previewable: boolean;
  /** Poster frame as a data URL */
  poster: string | null;
  /** Seed for the simulated scene shown when the file cannot be played */
  sceneSeed: number;
}

/** A risk situation found in the footage. Times are seconds from the start of the clip. */
export interface AnalysisFinding {
  id: string;
  module_id: ModuleId;
  category_id: string;
  severity: Severity;
  confidence: number;
  startSec: number;
  endSec: number;
  /** Who / what is involved, e.g. "Worker 2" or "Forklift 1 · Worker 3" */
  subject: string;
  description: string;
  measurements: EventMeasurement[];
  /** Evidence frame captured from the uploaded video (data URL) */
  thumbnail: string | null;
  seed: number;
}

export interface AnalysisRuleCheck {
  category_id: string;
  status: 'pass' | 'fail' | 'na';
  violations: number;
  critical: number;
  firstAt: number | null;
  note: string;
}

export interface BodyRegionScore {
  region: string;
  /** 0–100 load index */
  score: number;
  level: RiskState;
  driver: string | null;
}

export type ControlType = 'Elimination' | 'Engineering' | 'Administrative' | 'PPE';

export interface AnalysisRecommendation {
  id: string;
  priority: 'immediate' | 'short_term' | 'planned';
  control: ControlType;
  title: string;
  detail: string;
  category_id: string | null;
  findingIds: string[];
}

export interface AnalysisReport {
  /** 0–100 overall risk score */
  score: number;
  rating: AnalysisRating;
  summary: string;
  people: number;
  vehicles: number;
  /** Share of the footage with at least one active finding */
  timeAtRiskPct: number;
  findings: AnalysisFinding[];
  riskSeries: { t: number; score: number }[];
  safety: { ppeCompliance: number; checks: AnalysisRuleCheck[] } | null;
  ergonomics: {
    /** REBA, 1–15 */
    reba: number;
    /** RULA, 1–7 */
    rula: number;
    regions: BodyRegionScore[];
    /** % of footage time per posture risk band */
    posture: { neutral: number; moderate: number; high: number };
    lifts: number;
    repetitionRate: number;
  } | null;
  recommendations: AnalysisRecommendation[];
}

export interface FootageAnalysis {
  id: string;
  title: string;
  source: FootageSource;
  /** Free-text work task; steers which risks the simulation surfaces */
  task: string;
  modules: ModuleId[];
  sensitivity: AnalysisSensitivity;
  createdAt: number;
  createdBy: string;
  status: AnalysisStatus;
  elapsedMs: number;
  totalMs: number;
  completedAt: number | null;
  /** Generated when the analysis starts and revealed progressively */
  report: AnalysisReport;
}
