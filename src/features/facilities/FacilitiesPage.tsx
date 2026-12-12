import { useMemo } from 'react';
import { MapPin, Clock, ChevronRight } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { useEvents, useZoneStatuses } from '@/hooks/useData';
import { FACILITIES, ZONES } from '@/data/facilities';
import { DEMO_TODAY } from '@/data/clock';
import { eventsInRange } from '@/utils/analytics';
import { DOW, HOUR, fmtDate, fmtHour, parseDateKey } from '@/utils/time';
import { Card, PageHeader } from '@/components/common/ui';
import { DemoBadge, ModuleBadge, StatusBadge } from '@/components/common/Badges';
import { FacilitySelect, ModuleFilter } from '@/components/common/filters';

export function FacilitiesPage() {
  const facilityId = useAppStore((s) => s.facilityId);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const statuses = useZoneStatuses('all');
  const events = useEvents();
  const mid = parseDateKey(DEMO_TODAY);
  const todayByZone = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of eventsInRange(events, mid, mid + 24 * HOUR)) m.set(e.zone_id, (m.get(e.zone_id) ?? 0) + 1);
    return m;
  }, [events, mid]);
  const facilities = FACILITIES.filter((f) => facilityId === 'all' || f.id === facilityId);

  return (
    <div>
      <PageHeader title="Facilities & Zones" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="w-full md:hidden"><FacilitySelect className="w-full" /></div>
        <ModuleFilter />
      </div>
      <div className="space-y-4">
        {facilities.map((f) => {
          const zones = ZONES.filter((z) => z.facility_id === f.id);
          return (
            <Card key={f.id}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold">{f.name}</h2>
                    <span className="rounded bg-slate-100 px-1.5 font-mono text-[11px] text-slate-600">{f.code}</span>
                    {f.status === 'limited' && <StatusBadge state="unavailable" size="xs" label="Limited coverage" />}
                  </div>
                </div>
                <div className="space-y-1 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {f.location} · {f.timezone}</div>
                  <div className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> {fmtHour(f.operatingHours.start)}–{fmtHour(f.operatingHours.end)} · {f.operatingDays.map((d) => DOW[d]).join(', ')}</div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-slate-50 text-left text-xs text-slate-500">
                    <tr>
                      {['Zone', 'Modules', 'Cameras', 'Status', 'Events today', ''].map((h) => (
                        <th key={h} className="px-4 py-2 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {zones.map((z) => {
                      const st = statuses.get(z.id)!;
                      return (
                        <tr key={z.id} onClick={() => openDrawer({ type: 'zone', id: z.id })} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50">
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-slate-900 px-1.5 font-mono text-[11px] font-semibold text-white">{z.code}</span>
                              <span className="font-medium">{z.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5"><div className="flex flex-wrap gap-1">{z.active_modules.map((m) => <ModuleBadge key={m} moduleId={m} size="xs" />)}</div></td>
                          <td className="px-4 py-2.5 tabular-nums">{st.camerasOnline}/{st.camerasTotal} online</td>
                          <td className="px-4 py-2.5"><StatusBadge state={st.state} size="xs" /></td>
                          <td className="px-4 py-2.5 tabular-nums">{todayByZone.get(z.id) ?? 0}</td>
                          <td className="pr-3"><ChevronRight className="h-4 w-4 text-slate-300" /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
