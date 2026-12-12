import { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '@/stores/appStore';
import { ZONES } from '@/data/facilities';
import { zoneLiveStatus } from '@/utils/analytics';
import type { RiskEvent, Zone } from '@/types';

const byIdCache = new WeakMap<RiskEvent[], Map<string, RiskEvent>>();
export function eventMap(events: RiskEvent[]) {
  let m = byIdCache.get(events);
  if (!m) {
    m = new Map(events.map((e) => [e.id, e]));
    byIdCache.set(events, m);
  }
  return m;
}

export const useEvents = () => useAppStore((s) => s.events);
export const useNow = () => useAppStore((s) => s.simNow);
export function useEvent(id: string | undefined) {
  const events = useEvents();
  return id ? eventMap(events).get(id) : undefined;
}

export function useOngoing() {
  const events = useEvents();
  return useMemo(() => events.filter((e) => e.end_timestamp === null), [events]);
}

/** Live status for all zones (optionally a single facility), respecting the module filter */
export function useZoneStatuses(facilityId?: string) {
  const ongoing = useOngoing();
  const overrides = useAppStore((s) => s.cameraStatus);
  const module = useAppStore((s) => s.module);
  return useMemo(() => {
    const zones: Zone[] = ZONES.filter((z) => !facilityId || facilityId === 'all' || z.facility_id === facilityId);
    return new Map(zones.map((z) => [z.id, zoneLiveStatus(z, ongoing, overrides, module)]));
  }, [ongoing, overrides, module, facilityId]);
}

/** Brief simulated loading state when filters change (prototype affordance). */
export function useSimulatedLoading(deps: unknown[], ms = 320) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return loading;
}
