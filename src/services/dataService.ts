/**
 * Data access abstraction. Every component reads data through this service or
 * the store (which is seeded from it). To connect a real backend, replace the
 * bodies of these functions with API calls — the signatures stay the same.
 */
import type { Camera, DetectionCategory, Facility, IntelligenceModule, Organization, Outage, RiskEvent, Zone } from '@/types';
import { CAMERAS, FACILITIES, ORGANIZATION, ZONES } from '@/data/facilities';
import { CATEGORIES, MODULES } from '@/data/modules';
import { generateData } from '@/data/generator';

let cache: ReturnType<typeof generateData> | null = null;
const data = () => (cache ??= generateData());

export const dataService = {
  getOrganization: (): Organization => ORGANIZATION,
  getFacilities: (): Facility[] => FACILITIES,
  getZones: (facilityId?: string): Zone[] => (facilityId ? ZONES.filter((z) => z.facility_id === facilityId) : ZONES),
  getCameras: (zoneId?: string): Camera[] => (zoneId ? CAMERAS.filter((c) => c.zone_id === zoneId) : CAMERAS),
  getModules: (): IntelligenceModule[] => MODULES,
  getCategories: (moduleId?: string): DetectionCategory[] => (moduleId ? CATEGORIES.filter((c) => c.module_id === moduleId) : CATEGORIES),
  /** Fresh, mutable copy of the historical event set */
  getEvents: (): RiskEvent[] => data().events.map((e) => ({ ...e, history: [...e.history] })),
  getOutages: (): Outage[] => data().outages.map((o) => ({ ...o })),
};
