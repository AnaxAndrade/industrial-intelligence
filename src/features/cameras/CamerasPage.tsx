import { useState } from 'react';
import { Search, LayoutGrid, List, VideoOff } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { useNow, useOngoing } from '@/hooks/useData';
import { CAMERAS, FACILITY_BY_ID, ZONE_BY_ID } from '@/data/facilities';
import { cameraStatusOf } from '@/utils/analytics';
import { fmtRelative } from '@/utils/time';
import type { StreamStatus } from '@/types';
import { Card, EmptyState, PageHeader, Segmented } from '@/components/common/ui';
import { DemoBadge, ModuleBadge } from '@/components/common/Badges';
import { FacilitySelect } from '@/components/common/filters';
import { VideoPreview } from '@/components/events/VideoPreview';
import { CamStatus } from '@/components/events/GlobalDrawer';

export function CamerasPage() {
  const facilityId = useAppStore((s) => s.facilityId);
  const overrides = useAppStore((s) => s.cameraStatus);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const ongoing = useOngoing();
  const now = useNow();
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [status, setStatus] = useState<'all' | StreamStatus>('all');
  const [q, setQ] = useState('');

  const all = CAMERAS.filter((c) => facilityId === 'all' || c.facility_id === facilityId);
  const counts = { online: 0, degraded: 0, offline: 0 };
  all.forEach((c) => counts[cameraStatusOf(c, overrides)]++);
  const list = all.filter((c) => (status === 'all' || cameraStatusOf(c, overrides) === status) && `${c.name} ${c.camera_identifier} ${ZONE_BY_ID.get(c.zone_id)?.name}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <PageHeader title="Cameras" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-slate-400" />
          <input className="input w-full pl-8" placeholder="Search cameras…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="w-full md:hidden"><FacilitySelect className="w-full" /></div>
        <Segmented
          size="sm"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: `All (${all.length})` },
            { value: 'online', label: `Online (${counts.online})` },
            { value: 'degraded', label: `Degraded (${counts.degraded})` },
            { value: 'offline', label: `Offline (${counts.offline})` },
          ]}
        />
        <div className="flex-1" />
        <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'grid', label: <><LayoutGrid className="h-3.5 w-3.5" /> Grid</> }, { value: 'table', label: <><List className="h-3.5 w-3.5" /> Table</> }]} />
      </div>

      {list.length === 0 ? (
        <Card><EmptyState icon={VideoOff} title="No cameras match" body="Adjust the status filter or search." /></Card>
      ) : view === 'grid' ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {list.map((c) => {
            const s = cameraStatusOf(c, overrides);
            const z = ZONE_BY_ID.get(c.zone_id)!;
            return (
              <button key={c.id} onClick={() => openDrawer({ type: 'camera', id: c.id })} className="card group p-2 text-left transition hover:shadow-md">
                <VideoPreview camera={c} mode="live" compact offline={s === 'offline'} event={ongoing.find((e) => e.camera_id === c.id)} />
                <div className="mt-2 flex items-center justify-between gap-2 px-1">
                  <span className="truncate text-sm font-medium">{c.name}</span>
                  <CamStatus status={s} />
                </div>
                <div className="px-1 text-xs text-slate-500">
                  {FACILITY_BY_ID.get(c.facility_id)!.shortName} · {z.name} · <span className="font-mono">{c.camera_identifier}</span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>{['Identifier', 'Name', 'Facility / Zone', 'Status', 'Resolution', 'Model', 'Last seen', 'Modules'].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {list.map((c) => {
                const s = cameraStatusOf(c, overrides);
                return (
                  <tr key={c.id} onClick={() => openDrawer({ type: 'camera', id: c.id })} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-2 font-mono text-xs">{c.camera_identifier}</td>
                    <td className="px-4 py-2 font-medium">{c.name}</td>
                    <td className="px-4 py-2 text-slate-600">{FACILITY_BY_ID.get(c.facility_id)!.shortName} · {ZONE_BY_ID.get(c.zone_id)!.name}</td>
                    <td className="px-4 py-2"><CamStatus status={s} /></td>
                    <td className="px-4 py-2 tabular-nums">{c.resolution}</td>
                    <td className="px-4 py-2 text-slate-600">{c.model}</td>
                    <td className="px-4 py-2 text-slate-600">{s === 'offline' ? fmtRelative(c.last_seen_at, now) : 'Now'}</td>
                    <td className="px-4 py-2"><div className="flex gap-1">{c.enabled_modules.map((m) => <ModuleBadge key={m} moduleId={m} size="xs" />)}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
