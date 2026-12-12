import type { DetectionCategory, IntelligenceModule } from '@/types';

/**
 * Intelligence module registry. The application shell, filters and reports
 * are driven from this list — adding a module here (plus categories/metrics)
 * makes it available without redesigning the shell.
 */
export const MODULES: IntelligenceModule[] = [
  {
    id: 'safety',
    name: 'Safety Intelligence',
    shortName: 'Safety',
    description:
      'Detects unsafe situations, workplace hazards, accidents and potentially dangerous behavior.',
    icon: 'shield',
    enabled: true,
    status: 'active',
    dataShape: ['discrete_event'],
    reportViews: ['critical_incidents', 'near_miss', 'ppe_compliance', 'vehicle_pedestrian', 'repeat_incidents', 'time_to_ack'],
    supported_metrics: [
      { id: 'safety_events', module_id: 'safety', name: 'Safety events', unit: 'events', kind: 'rate', description: 'Discrete safety events', classification: 'risk' },
      { id: 'ppe_compliance', module_id: 'safety', name: 'PPE compliance', unit: '%', kind: 'percentage', description: 'Share of observed workers wearing required PPE', classification: 'risk' },
    ],
  },
  {
    id: 'ergonomics',
    name: 'Ergonomics Intelligence',
    shortName: 'Ergonomics',
    description:
      'Analyzes ergonomic risk: incorrect posture, unsafe lifting, repetitive movements and prolonged physical exposure.',
    icon: 'person',
    enabled: true,
    status: 'active',
    dataShape: ['discrete_event', 'time_measurement'],
    reportViews: ['exposure_duration', 'posture_breakdown', 'repetition', 'exposure_trend'],
    supported_metrics: [
      { id: 'ergo_exposure', module_id: 'ergonomics', name: 'Ergonomic exposure', unit: 'min', kind: 'exposure', description: 'Minutes of at-risk posture or movement per hour', classification: 'risk' },
      { id: 'repetition_rate', module_id: 'ergonomics', name: 'Repetitive movement frequency', unit: 'reps/min', kind: 'rate', description: 'Average repetitive motion frequency', classification: 'risk' },
    ],
  },
  {
    id: 'robotics',
    name: 'Robotics Monitoring',
    shortName: 'Robotics',
    description: 'Robot cell state, downtime intervals and human-robot interaction zones.',
    icon: 'bot',
    enabled: false,
    status: 'coming_soon',
    dataShape: ['state_interval'],
    reportViews: [],
    supported_metrics: [
      { id: 'robot_downtime', module_id: 'robotics', name: 'Robot downtime', unit: 'min', kind: 'state', description: 'Machine-state interval', classification: 'none' },
    ],
  },
  {
    id: 'equipment',
    name: 'Equipment Health',
    shortName: 'Equipment',
    description: 'Visual equipment condition, leaks, smoke and abnormal operation.',
    icon: 'cog',
    enabled: false,
    status: 'coming_soon',
    dataShape: ['discrete_event', 'continuous'],
    reportViews: [],
    supported_metrics: [],
  },
  {
    id: 'environment',
    name: 'Environmental Monitoring',
    shortName: 'Environment',
    description: 'Continuous measurements such as temperature, dust and visibility.',
    icon: 'thermo',
    enabled: false,
    status: 'coming_soon',
    dataShape: ['continuous'],
    reportViews: [],
    supported_metrics: [
      { id: 'temperature', module_id: 'environment', name: 'Ambient temperature', unit: '°C', kind: 'continuous', description: 'Continuous measurement', classification: 'none' },
    ],
  },
];

export const ACTIVE_MODULES = MODULES.filter((m) => m.status === 'active');

export const CATEGORIES: DetectionCategory[] = [
  // ── Safety ──
  { id: 's-vehicle', module_id: 'safety', name: 'Unsafe vehicle operation', description: 'Forklift or vehicle operated above speed limits or outside lanes.', kind: 'discrete', group: 'vehicle', severity_configuration: { criticalProbability: 0.3, criticalRule: 'Speed > 12 km/h or pedestrians within 3 m', warningRule: 'Lane deviation or speed > 8 km/h' }, durationRange: [6, 60] },
  { id: 's-forklift-ped', module_id: 'safety', name: 'Forklift–pedestrian proximity', description: 'Pedestrian and moving forklift within unsafe distance (near miss).', kind: 'discrete', group: 'vehicle', nearMiss: true, severity_configuration: { criticalProbability: 0.35, criticalRule: 'Distance < 1.5 m', warningRule: 'Distance < 3 m' }, durationRange: [3, 25] },
  { id: 's-ppe', module_id: 'safety', name: 'Missing PPE', description: 'Worker without required personal protective equipment.', kind: 'discrete', group: 'ppe', severity_configuration: { criticalProbability: 0.04, criticalRule: 'Missing respiratory / face protection during active process', warningRule: 'Missing helmet, vest, gloves or glasses' }, durationRange: [15, 240] },
  { id: 's-fall', module_id: 'safety', name: 'Fall detected', description: 'Person fall to ground level or from height.', kind: 'discrete', group: 'fall', severity_configuration: { criticalProbability: 0.85, criticalRule: 'Person on ground > 5 s', warningRule: 'Recovered within 5 s' }, durationRange: [8, 40] },
  { id: 's-slip', module_id: 'safety', name: 'Slip / trip risk', description: 'Slip, trip or stumble without full fall.', kind: 'discrete', group: 'fall', nearMiss: true, severity_configuration: { criticalProbability: 0.06, criticalRule: 'Near fall at height', warningRule: 'Stumble detected' }, durationRange: [2, 10] },
  { id: 's-restricted', module_id: 'safety', name: 'Restricted-zone violation', description: 'Entry into a restricted or exclusion area.', kind: 'discrete', group: 'restricted', severity_configuration: { criticalProbability: 0.15, criticalRule: 'Entry during active hazard', warningRule: 'Unauthorized entry' }, durationRange: [10, 180] },
  { id: 's-machinery', module_id: 'safety', name: 'Unsafe machinery interaction', description: 'Hands or body within machine guarding envelope.', kind: 'discrete', group: 'machinery', severity_configuration: { criticalProbability: 0.3, criticalRule: 'Body inside envelope while machine in motion', warningRule: 'Reaching near guard' }, durationRange: [3, 30] },
  { id: 's-lifting-equip', module_id: 'safety', name: 'Unsafe lifting equipment interaction', description: 'Person beneath suspended load or crane path.', kind: 'discrete', group: 'machinery', nearMiss: true, severity_configuration: { criticalProbability: 0.28, criticalRule: 'Person under suspended load', warningRule: 'Person in swing radius' }, durationRange: [5, 45] },
  // ── Ergonomics ──
  { id: 'e-lifting', module_id: 'ergonomics', name: 'Improper lifting posture', description: 'Lifting with trunk flexion and straight legs.', kind: 'exposure', group: 'posture', severity_configuration: { criticalProbability: 0.08, criticalRule: 'Trunk flexion > 60° with estimated load > 15 kg', warningRule: 'Trunk flexion > 45° during lift' }, durationRange: [20, 140] },
  { id: 'e-awkward', module_id: 'ergonomics', name: 'Awkward posture', description: 'Sustained twisting, overhead work or neck flexion.', kind: 'exposure', group: 'posture', severity_configuration: { criticalProbability: 0.04, criticalRule: 'Sustained > 10 min', warningRule: 'Sustained > 60 s' }, durationRange: [60, 600] },
  { id: 'e-repetitive', module_id: 'ergonomics', name: 'Repetitive movement exposure', description: 'High-frequency repetitive upper-limb movement.', kind: 'exposure', group: 'repetition', severity_configuration: { criticalProbability: 0.05, criticalRule: '> 30 reps/min for > 20 min', warningRule: '> 20 reps/min for > 5 min' }, durationRange: [300, 1500] },
  { id: 'e-bending', module_id: 'ergonomics', name: 'Prolonged bending', description: 'Trunk flexion held beyond recommended duration.', kind: 'exposure', group: 'posture', severity_configuration: { criticalProbability: 0.05, criticalRule: 'Flexion > 45° for > 5 min', warningRule: 'Flexion > 30° for > 60 s' }, durationRange: [60, 420] },
  { id: 'e-reaching', module_id: 'ergonomics', name: 'Excessive reaching', description: 'Arm extension beyond comfortable reach envelope.', kind: 'exposure', group: 'posture', severity_configuration: { criticalProbability: 0.02, criticalRule: 'Shoulder elevation > 90° repeated', warningRule: 'Reach > 60 cm repeatedly' }, durationRange: [30, 300] },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export const MODULE_BY_ID = new Map(MODULES.map((m) => [m.id, m]));

export const categoryName = (id: string) => CATEGORY_BY_ID.get(id)?.name ?? id;
export const moduleName = (id: string) => MODULE_BY_ID.get(id)?.shortName ?? id;
