import { AlertOctagon, AlertTriangle, CheckCircle2, CircleSlash, HardHat, PersonStanding, Bot, Cog, Thermometer, Boxes } from 'lucide-react';
import type { ReviewStatus, RiskState, Severity } from '@/types';
import { RISK_META, REVIEW_META } from '@/utils/risk';
import { MODULE_BY_ID } from '@/data/modules';
import { cn } from '@/utils/cn';
import { Tip } from './Tip';

export const RISK_ICON = { normal: CheckCircle2, warning: AlertTriangle, critical: AlertOctagon, unavailable: CircleSlash } as const;

/** Monitoring state badge — always icon + label, never color alone. */
export function StatusBadge({ state, size = 'sm', label }: { state: RiskState; size?: 'xs' | 'sm'; label?: string }) {
  const m = RISK_META[state];
  const Icon = RISK_ICON[state];
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full border font-medium whitespace-nowrap', m.bg, m.text, m.border, size === 'xs' ? 'px-1.5 py-0 text-[11px]' : 'px-2 py-0.5 text-xs')}>
      <Icon className={size === 'xs' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      {label ?? m.label}
    </span>
  );
}

export function SeverityBadge({ severity, size = 'sm' }: { severity: Severity; size?: 'xs' | 'sm' }) {
  return (
    <Tip content="Event severity — the risk classification assigned at detection. It does not change when the event is reviewed.">
      <StatusBadge state={severity} size={size} />
    </Tip>
  );
}

export function ReviewBadge({ status, size = 'sm' }: { status: ReviewStatus; size?: 'xs' | 'sm' }) {
  const m = REVIEW_META[status];
  return (
    <span title={m.description} className={cn('inline-flex shrink-0 items-center rounded-md font-medium whitespace-nowrap ring-1 ring-inset', m.cls, size === 'xs' ? 'px-1.5 text-[11px]' : 'px-2 py-0.5 text-xs')}>
      {m.label}
    </span>
  );
}

export const MODULE_ICONS: Record<string, typeof HardHat> = { shield: HardHat, person: PersonStanding, bot: Bot, cog: Cog, thermo: Thermometer };
export const moduleIcon = (id: string) => MODULE_ICONS[MODULE_BY_ID.get(id)?.icon ?? ''] ?? Boxes;

export function ModuleBadge({ moduleId, size = 'sm' }: { moduleId: string; size?: 'xs' | 'sm' }) {
  const m = MODULE_BY_ID.get(moduleId);
  const Icon = moduleIcon(moduleId);
  const tone = moduleId === 'safety' ? 'bg-blue-50 text-blue-700 ring-blue-200' : moduleId === 'ergonomics' ? 'bg-teal-50 text-teal-700 ring-teal-200' : 'bg-slate-50 text-slate-600 ring-slate-200';
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-md font-medium whitespace-nowrap ring-1 ring-inset', tone, size === 'xs' ? 'px-1.5 text-[11px]' : 'px-2 py-0.5 text-xs')}>
      <Icon className="h-3 w-3" />
      {m?.shortName ?? moduleId}
    </span>
  );
}

/** AI confidence — deliberately neutral (indigo) so it is never read as severity. */
export function Confidence({ value, compact }: { value: number; compact?: boolean }) {
  const p = Math.round(value * 100);
  return (
    <Tip content="AI confidence: how certain the model is that the detection is correct. It is independent of risk severity.">
      <span className="inline-flex items-center gap-1.5">
        {!compact && (
          <span className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100">
            <span className="block h-full rounded-full bg-indigo-500" style={{ width: `${p}%` }} />
          </span>
        )}
        <span className="font-mono text-xs text-slate-700 tabular-nums">{p}%</span>
      </span>
    </Tip>
  );
}

export function StateDot({ state, pulse }: { state: RiskState; pulse?: boolean }) {
  return (
    <span className="relative inline-flex h-2.5 w-2.5 shrink-0">
      {pulse && <span className={cn('pulse-ring absolute inset-0 rounded-full', RISK_META[state].dot)} />}
      <span className={cn('relative inline-flex h-2.5 w-2.5 rounded-full', RISK_META[state].dot)} />
    </span>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  return (
    <Tip content="All cameras, AI detections and live updates in this prototype are simulated demo data. No real camera, AI model or backend is connected.">
      <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-md border border-dashed whitespace-nowrap border-indigo-300 bg-indigo-50/60 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-indigo-700 uppercase', className)}>
        Demo data
      </span>
    </Tip>
  );
}
