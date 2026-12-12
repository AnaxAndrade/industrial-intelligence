import type { RiskEvent } from '@/types';
import { categoryName } from '@/data/modules';
import { FACILITY_BY_ID, ZONE_BY_ID } from '@/data/facilities';
import { DEMO_TODAY } from '@/data/clock';
import { dateKey, fmtDate, fmtDuration, fmtTime } from '@/utils/time';
import { eventDuration } from '@/utils/analytics';
import { RISK_META, REVIEW_META } from '@/utils/risk';
import { useNow } from '@/hooks/useData';
import { RISK_ICON } from '@/components/common/Badges';
import { cn } from '@/utils/cn';

/** Compact alert row: severity icon · category · zone/time · status. */
export function EventCard({ event, onClick, selected, showFacility }: { event: RiskEvent; onClick?: () => void; selected?: boolean; showFacility?: boolean }) {
  const now = useNow();
  const zone = ZONE_BY_ID.get(event.zone_id);
  const ongoing = event.end_timestamp === null;
  const Icon = RISK_ICON[event.severity];
  const time = dateKey(event.start_timestamp) === DEMO_TODAY ? fmtTime(event.start_timestamp) : `${fmtDate(event.start_timestamp)}, ${fmtTime(event.start_timestamp)}`;
  return (
    <button
      onClick={onClick}
      aria-label={`${RISK_META[event.severity].label}: ${categoryName(event.category_id)}`}
      className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition', selected ? 'bg-indigo-50' : 'hover:bg-slate-50')}
    >
      <Icon className={cn('h-4 w-4 shrink-0', RISK_META[event.severity].text)} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-900">{categoryName(event.category_id)}</span>
        <span className="block truncate text-xs text-slate-500">
          {zone?.code} {zone?.name}
          {showFacility && ` · ${FACILITY_BY_ID.get(event.facility_id)?.shortName}`} · {time}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        {ongoing ? (
          <span className="inline-flex items-center gap-1 rounded bg-red-600 px-1.5 text-[11px] font-semibold text-white tabular-nums">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> {fmtDuration(eventDuration(event, now))}
          </span>
        ) : (
          <span className="text-xs text-slate-500 tabular-nums">{fmtDuration(event.duration_seconds)}</span>
        )}
        <span className={cn('text-[11px]', event.status === 'new' ? 'font-semibold text-indigo-600' : 'text-slate-400')}>{REVIEW_META[event.status].label}</span>
      </span>
    </button>
  );
}
