import type { Camera, DecorShape, Facility, Organization, StreamStatus, Zone } from '@/types';
import { DEMO_NOW } from './clock';

export const ORGANIZATION: Organization = {
  id: 'org-1',
  name: 'Industrial Group',
  logo: '',
  timezone: 'America/New_York',
  subscription_plan: 'Enterprise',
};

// ─── Layout helpers (SVG viewBox 1000 × 600) ──────────────────────────────────
const racks = (x: number, y: number, rows: number, w: number, h: number, gap: number): DecorShape[] =>
  Array.from({ length: rows }, (_, i) => ({ kind: 'rect' as const, x, y: y + i * (h + gap), w, h }));
const cols = (x: number, y: number, n: number, w: number, h: number, gap: number): DecorShape[] =>
  Array.from({ length: n }, (_, i) => ({ kind: 'rect' as const, x: x + i * (w + gap), y, w, h }));

export const FACILITIES: Facility[] = [
  {
    id: 'fac-a',
    organization_id: 'org-1',
    name: 'Factory A — Assembly Plant',
    shortName: 'Factory A',
    code: 'FA',
    location: 'Columbus, OH',
    timezone: 'America/New_York',
    status: 'operational',
    description: 'Final assembly, welding and packaging of industrial pump units. Two shifts.',
    operatingHours: { start: 6, end: 20 },
    operatingDays: [1, 2, 3, 4, 5, 6],
    layout: {
      width: 1000,
      height: 600,
      decor: [
        ...racks(45, 70, 4, 220, 26, 30),
        ...cols(335, 95, 5, 58, 34, 18),
        { kind: 'rect', x: 330, y: 160, w: 340, h: 16 },
        ...cols(335, 205, 5, 58, 34, 18),
        ...cols(735, 70, 3, 64, 64, 18),
        ...cols(735, 175, 3, 64, 64, 18),
        { kind: 'rect', x: 45, y: 380, w: 280, h: 14 },
        { kind: 'rect', x: 45, y: 460, w: 280, h: 14 },
        ...cols(60, 505, 4, 50, 44, 20),
        { kind: 'line', x: 380, y: 400, x2: 680, y2: 400, dashed: true },
        { kind: 'line', x: 380, y: 480, x2: 680, y2: 480, dashed: true },
        { kind: 'rect', x: 520, y: 505, w: 70, h: 50 },
        ...racks(735, 345, 5, 230, 22, 22),
        { kind: 'label', x: 530, y: 596, label: 'DOCK DOORS 1–4' },
      ],
    },
  },
  {
    id: 'fac-b',
    organization_id: 'org-1',
    name: 'Distribution Center B',
    shortName: 'DC B',
    code: 'DB',
    location: 'Allentown, PA',
    timezone: 'America/New_York',
    status: 'operational',
    description: 'Regional distribution hub with high-bay storage and automated sorting. 7 days a week.',
    operatingHours: { start: 6, end: 20 },
    operatingDays: [0, 1, 2, 3, 4, 5, 6],
    layout: {
      width: 1000,
      height: 600,
      decor: [
        ...racks(40, 60, 8, 40, 46, 20),
        ...racks(140, 60, 8, 60, 18, 48),
        { kind: 'rect', x: 260, y: 140, w: 310, h: 18 },
        { kind: 'rect', x: 260, y: 200, w: 310, h: 18 },
        ...cols(270, 60, 6, 40, 40, 12),
        ...cols(260, 350, 4, 70, 40, 16),
        ...cols(260, 450, 4, 70, 40, 16),
        ...racks(635, 50, 9, 320, 14, 24),
        ...cols(630, 440, 4, 30, 110, 10),
        ...racks(815, 430, 4, 140, 16, 20),
      ],
    },
  },
  {
    id: 'fac-c',
    organization_id: 'org-1',
    name: 'Construction Site C',
    shortName: 'Site C',
    code: 'SC',
    location: 'Newark, NJ',
    timezone: 'America/New_York',
    status: 'limited',
    description: 'Mid-rise commercial building, structural and facade phase. Crane cameras being relocated.',
    operatingHours: { start: 7, end: 17 },
    operatingDays: [1, 2, 3, 4, 5, 6],
    layout: {
      width: 1000,
      height: 600,
      decor: [
        { kind: 'rect', x: 40, y: 60, w: 70, h: 40 },
        { kind: 'line', x: 130, y: 240, x2: 130, y2: 40, dashed: true },
        { kind: 'rect', x: 300, y: 70, w: 350, h: 210, dashed: true },
        { kind: 'rect', x: 360, y: 120, w: 230, h: 110 },
        ...racks(730, 50, 10, 230, 30, 22),
        { kind: 'circle', x: 470, y: 460, r: 85, dashed: true },
        { kind: 'rect', x: 455, y: 445, w: 30, h: 30 },
        ...cols(45, 320, 3, 50, 90, 14),
        ...cols(45, 450, 3, 50, 90, 14),
      ],
    },
  },
];

type ProfileInput = Omit<Zone, 'facility_id' | 'monitoring_status'> & Partial<Pick<Zone, 'monitoring_status'>>;
const z = (facility_id: string, p: ProfileInput): Zone => ({ monitoring_status: 'active', facility_id, ...p });

export const ZONES: Zone[] = [
  // ── Factory A ──
  z('fac-a', { id: 'fa-z1', code: 'Z1', name: 'Raw Materials', description: 'Inbound raw material staging and racking.', floor_or_area: 'Ground floor · West', active_modules: ['safety', 'ergonomics'], shape: { x: 20, y: 20, w: 270, h: 260 }, profile: { rates: { safety: 0.1, ergonomics: 0.12 }, categories: [['s-vehicle', 2], ['s-slip', 2], ['s-ppe', 1], ['e-lifting', 4], ['e-bending', 2]], critMult: 1 } }),
  z('fac-a', { id: 'fa-z2', code: 'Z2', name: 'Assembly', description: 'Pump assembly line with 10 manual stations.', floor_or_area: 'Ground floor · Central', active_modules: ['safety', 'ergonomics'], shape: { x: 305, y: 20, w: 390, h: 260 }, profile: { rates: { safety: 0.08, ergonomics: 0.36 }, categories: [['s-machinery', 2], ['s-ppe', 1], ['e-lifting', 3], ['e-awkward', 4], ['e-reaching', 3], ['e-repetitive', 2]], critMult: 1, correctiveAction: { date: '2026-10-15', module: 'ergonomics', factor: 0.75, label: 'Height-adjustable workstations installed' } } }),
  z('fac-a', { id: 'fa-z3', code: 'Z3', name: 'Welding', description: 'Six robotic and manual welding booths.', floor_or_area: 'Ground floor · East', active_modules: ['safety'], shape: { x: 710, y: 20, w: 270, h: 260 }, profile: { rates: { safety: 0.22 }, categories: [['s-ppe', 6], ['s-machinery', 2], ['s-restricted', 2]], critMult: 1 } }),
  z('fac-a', { id: 'fa-z4', code: 'Z4', name: 'Packaging', description: 'Conveyor-fed packing and palletizing.', floor_or_area: 'Ground floor · South-west', active_modules: ['safety', 'ergonomics'], shape: { x: 20, y: 300, w: 330, h: 280 }, profile: { rates: { safety: 0.06, ergonomics: 0.28 }, categories: [['s-slip', 1], ['s-ppe', 1], ['e-repetitive', 6], ['e-bending', 2], ['e-reaching', 2]], critMult: 1 } }),
  z('fac-a', { id: 'fa-z5', code: 'Z5', name: 'Forklift Area', description: 'Shared forklift lanes and pedestrian crossings.', floor_or_area: 'Ground floor · South', active_modules: ['safety'], shape: { x: 365, y: 300, w: 330, h: 280 }, profile: { rates: { safety: 0.4 }, categories: [['s-vehicle', 5], ['s-forklift-ped', 5], ['s-restricted', 1]], critMult: 1.3, correctiveAction: { date: '2026-11-01', module: 'safety', factor: 0.55, label: 'Speed limiters & pedestrian barriers installed' } } }),
  z('fac-a', { id: 'fa-z6', code: 'Z6', name: 'Storage', description: 'Finished goods racking, mezzanine and dock.', floor_or_area: 'Ground floor · South-east', active_modules: ['safety', 'ergonomics'], shape: { x: 710, y: 300, w: 270, h: 280 }, profile: { rates: { safety: 0.1, ergonomics: 0.12 }, categories: [['s-fall', 1], ['s-slip', 2], ['s-lifting-equip', 2], ['s-vehicle', 1], ['e-lifting', 3], ['e-reaching', 2]], critMult: 1 } }),
  // ── Distribution Center B ──
  z('fac-b', { id: 'db-z1', code: 'Z1', name: 'Inbound Docks', description: '12 inbound dock doors and unloading.', floor_or_area: 'West wall', active_modules: ['safety', 'ergonomics'], shape: { x: 20, y: 20, w: 200, h: 560 }, profile: { rates: { safety: 0.3, ergonomics: 0.25 }, categories: [['s-vehicle', 3], ['s-forklift-ped', 3], ['s-slip', 1], ['e-lifting', 4], ['e-bending', 2]], critMult: 1.1 } }),
  z('fac-b', { id: 'db-z2', code: 'Z2', name: 'Sorting', description: 'Automated cross-belt sorter with manual induction.', floor_or_area: 'Central · North', active_modules: ['safety', 'ergonomics'], shape: { x: 235, y: 20, w: 360, h: 270 }, profile: { rates: { safety: 0.08, ergonomics: 0.35 }, categories: [['s-machinery', 2], ['s-ppe', 1], ['e-repetitive', 5], ['e-reaching', 3], ['e-awkward', 1]], critMult: 1 } }),
  z('fac-b', { id: 'db-z3', code: 'Z3', name: 'Pick & Pack', description: 'Manual pick and pack stations.', floor_or_area: 'Central · South', active_modules: ['safety', 'ergonomics'], shape: { x: 235, y: 305, w: 360, h: 275 }, profile: { rates: { safety: 0.05, ergonomics: 0.4 }, categories: [['s-slip', 1], ['e-repetitive', 3], ['e-lifting', 3], ['e-bending', 2], ['e-reaching', 2]], critMult: 1 } }),
  z('fac-b', { id: 'db-z4', code: 'Z4', name: 'High-bay Racking', description: '40 ft high-bay racking with reach trucks.', floor_or_area: 'East · North', active_modules: ['safety'], shape: { x: 610, y: 20, w: 370, h: 370 }, profile: { rates: { safety: 0.25 }, categories: [['s-vehicle', 2], ['s-forklift-ped', 3], ['s-lifting-equip', 2], ['s-fall', 1], ['s-restricted', 1]], critMult: 1.1 } }),
  z('fac-b', { id: 'db-z5', code: 'Z5', name: 'Battery Charging', description: 'Forklift battery charging room.', floor_or_area: 'East · South', active_modules: ['safety'], shape: { x: 610, y: 405, w: 170, h: 175 }, profile: { rates: { safety: 0.07 }, categories: [['s-ppe', 3], ['s-restricted', 3]], critMult: 1 } }),
  z('fac-b', { id: 'db-z6', code: 'Z6', name: 'Outbound Docks', description: 'Outbound staging and trailer loading.', floor_or_area: 'South-east', active_modules: ['safety', 'ergonomics'], shape: { x: 795, y: 405, w: 185, h: 175 }, profile: { rates: { safety: 0.28, ergonomics: 0.18 }, categories: [['s-vehicle', 3], ['s-forklift-ped', 2], ['s-slip', 1], ['e-lifting', 3]], critMult: 1 } }),
  // ── Construction Site C ──
  z('fac-c', { id: 'sc-z1', code: 'Z1', name: 'Site Entrance', description: 'Gate, induction and vehicle access.', floor_or_area: 'North-west', active_modules: ['safety'], shape: { x: 20, y: 20, w: 220, h: 240 }, profile: { rates: { safety: 0.15 }, categories: [['s-ppe', 4], ['s-vehicle', 2], ['s-restricted', 2]], critMult: 1 } }),
  z('fac-c', { id: 'sc-z2', code: 'Z2', name: 'Excavation', description: 'Foundation excavation and shoring.', floor_or_area: 'Central', active_modules: ['safety', 'ergonomics'], shape: { x: 255, y: 20, w: 440, h: 300 }, profile: { rates: { safety: 0.25, ergonomics: 0.15 }, categories: [['s-fall', 1], ['s-slip', 3], ['s-restricted', 3], ['s-machinery', 2], ['e-bending', 3], ['e-lifting', 2]], critMult: 1.2 } }),
  z('fac-c', { id: 'sc-z3', code: 'Z3', name: 'Scaffolding / Facade', description: 'East elevation scaffolding, levels 1–6.', floor_or_area: 'East elevation', active_modules: ['safety', 'ergonomics'], shape: { x: 710, y: 20, w: 270, h: 560 }, profile: { rates: { safety: 0.3, ergonomics: 0.12 }, categories: [['s-fall', 2], ['s-ppe', 4], ['s-slip', 2], ['e-awkward', 3], ['e-reaching', 2]], critMult: 1.2 } }),
  z('fac-c', { id: 'sc-z4', code: 'Z4', name: 'Crane Operations', description: 'Tower crane swing radius and lifting area.', floor_or_area: 'South', active_modules: ['safety'], shape: { x: 255, y: 335, w: 440, h: 245 }, monitoring_status: 'paused', pausedSince: '2026-11-28', pausedReason: 'Camera mast relocation — monitoring paused', profile: { rates: { safety: 0.2 }, categories: [['s-lifting-equip', 5], ['s-restricted', 2], ['s-ppe', 1]], critMult: 1.2 } }),
  z('fac-c', { id: 'sc-z5', code: 'Z5', name: 'Material Laydown', description: 'Rebar, formwork and material staging.', floor_or_area: 'South-west', active_modules: ['safety', 'ergonomics'], shape: { x: 20, y: 275, w: 220, h: 305 }, profile: { rates: { safety: 0.12, ergonomics: 0.2 }, categories: [['s-vehicle', 2], ['s-slip', 1], ['e-lifting', 4], ['e-bending', 2]], critMult: 1 } }),
];

// ─── Cameras (2–3 per zone) ───────────────────────────────────────────────────
type CamSpec = [label: string, dx: number, dy: number, status?: StreamStatus];
const CAMERA_SPECS: Record<string, CamSpec[]> = {
  'fa-z1': [['North Bay', 0.12, 0.14, 'offline'], ['Racking Aisle', 0.86, 0.84, 'offline']],
  'fa-z2': [['Line Start', 0.08, 0.12], ['Line Mid', 0.5, 0.88], ['Line End', 0.93, 0.12]],
  'fa-z3': [['Booth Row A', 0.12, 0.12], ['Booth Row B', 0.88, 0.88]],
  'fa-z4': [['Conveyor', 0.1, 0.1], ['Palletizer', 0.9, 0.88]],
  'fa-z5': [['Crossing North', 0.1, 0.1], ['Crossing South', 0.9, 0.9], ['Dock Approach', 0.5, 0.1]],
  'fa-z6': [['Mezzanine', 0.12, 0.1], ['Racking', 0.88, 0.9]],
  'db-z1': [['Doors 1–6', 0.5, 0.06], ['Doors 7–12', 0.5, 0.94], ['Staging', 0.15, 0.5]],
  'db-z2': [['Induction', 0.08, 0.1], ['Sorter Exit', 0.92, 0.9]],
  'db-z3': [['Stations 1–8', 0.08, 0.1], ['Stations 9–16', 0.92, 0.9]],
  'db-z4': [['Aisle 1–6', 0.08, 0.08], ['Aisle 7–12', 0.92, 0.5, 'degraded'], ['Cross Aisle', 0.5, 0.94]],
  'db-z5': [['Charging Room', 0.5, 0.12], ['Door', 0.88, 0.85]],
  'db-z6': [['Trailer Doors', 0.15, 0.12], ['Staging Lanes', 0.85, 0.88]],
  'sc-z1': [['Gate', 0.12, 0.12], ['Induction Cabin', 0.85, 0.88]],
  'sc-z2': [['Pit North', 0.08, 0.1], ['Pit South', 0.92, 0.9], ['Ramp', 0.5, 0.94]],
  'sc-z3': [['Levels 1–3', 0.15, 0.06], ['Levels 4–6', 0.85, 0.5, 'offline'], ['Hoist', 0.5, 0.95]],
  'sc-z4': [['Crane Mast', 0.1, 0.12, 'offline'], ['Lift Area', 0.9, 0.85, 'offline']],
  'sc-z5': [['Rebar Yard', 0.12, 0.08], ['Formwork', 0.88, 0.92]],
};

const RESOLUTIONS = ['1920×1080', '2560×1440', '1920×1080', '3840×2160'];
const MODELS = ['Axis P3268-LVE', 'Hanwha XNV-8081Z', 'Bosch FLEXIDOME 5100i', 'Axis Q1656'];

export const CAMERAS: Camera[] = ZONES.flatMap((zone, zi) => {
  const fac = FACILITIES.find((f) => f.id === zone.facility_id)!;
  return (CAMERA_SPECS[zone.id] ?? []).map(([label, dx, rawDy, status], i) => {
    // keep markers clear of the zone label (top-left corner)
    const dy = dx < 0.7 && rawDy < 0.4 ? 0.9 : rawDy;
    const s: StreamStatus = status ?? 'online';
    const offlineSince = zone.id === 'fa-z1' ? DEMO_NOW - 40 * 60_000 : DEMO_NOW - (2 + zi) * 3600_000;
    return {
      id: `${zone.id}-c${i + 1}`,
      zone_id: zone.id,
      facility_id: zone.facility_id,
      name: `${zone.code} ${label}`,
      camera_identifier: `${fac.code}-${zone.code}-C${String(i + 1).padStart(2, '0')}`,
      stream_status: s,
      resolution: RESOLUTIONS[(zi + i) % RESOLUTIONS.length],
      last_seen_at: s === 'offline' ? offlineSince : DEMO_NOW,
      enabled_modules: zone.active_modules,
      position: { x: zone.shape.x + zone.shape.w * dx, y: zone.shape.y + zone.shape.h * dy },
      model: MODELS[(zi * 3 + i) % MODELS.length],
    };
  });
});

export const FACILITY_BY_ID = new Map(FACILITIES.map((f) => [f.id, f]));
export const ZONE_BY_ID = new Map(ZONES.map((zn) => [zn.id, zn]));
export const CAMERA_BY_ID = new Map(CAMERAS.map((c) => [c.id, c]));
export const zonesOf = (facilityId: string) => ZONES.filter((zn) => zn.facility_id === facilityId);
export const camerasOfZone = (zoneId: string) => CAMERAS.filter((c) => c.zone_id === zoneId);

export const SUPERVISORS = ['M. Alvarez', 'J. Chen', 'R. Okafor', 'S. Patel', 'L. Novak'];
export const CURRENT_USER = { name: 'Dana Whitfield', role: 'EHS Director', initials: 'DW' };
