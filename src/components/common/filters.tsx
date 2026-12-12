import { Building2, Layers } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { FACILITIES } from '@/data/facilities';
import { ACTIVE_MODULES } from '@/data/modules';
import { Segmented, Select } from './ui';
import { moduleIcon } from './Badges';
import type { ModuleFilter as MF } from '@/types';

export function FacilitySelect({ allowAll = true, className }: { allowAll?: boolean; className?: string }) {
  const facilityId = useAppStore((s) => s.facilityId);
  const setFacility = useAppStore((s) => s.setFacility);
  const options = [
    ...(allowAll ? [{ value: 'all', label: 'All facilities (organization)' }] : []),
    ...FACILITIES.map((f) => ({ value: f.id, label: f.name })),
  ];
  return <Select label="Facility" icon={Building2} value={facilityId} onChange={setFacility} options={options} className={className ?? 'w-full sm:w-64'} />;
}

export function ModuleFilter({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const module = useAppStore((s) => s.module);
  const setModule = useAppStore((s) => s.setModule);
  return (
    <Segmented<MF>
      size={size}
      value={module}
      onChange={setModule}
      options={[
        { value: 'all', label: <><Layers className="h-3.5 w-3.5" /> All modules</> },
        ...ACTIVE_MODULES.map((m) => {
          const Icon = moduleIcon(m.id);
          return { value: m.id, label: <><Icon className="h-3.5 w-3.5" /> {m.shortName}</> };
        }),
      ]}
    />
  );
}
