import { useEffect, useRef, useState } from 'react';
import type { TimelineCell, TimelineRow } from '@/utils/analytics';
import { eventEnd } from '@/utils/analytics';
import { RISK_META } from '@/utils/risk';
import { categoryName } from '@/data/modules';
import { fmtDuration, fmtTime, fmtMinutes, MIN } from '@/utils/time';
import { Tip } from '@/components/common/Tip';
import { cn } from '@/utils/cn';
import type { RiskEvent } from '@/types';

export interface CellClick {
  row: TimelineRow;
  cell: TimelineCell;
}

/**
 * Zones (rows) × time intervals (columns). Cell color = worst state in the
 * interval; the thin markers under each row show exact event start/end times.
 */
export function TimelineMatrix({
  rows,
  slots,
  intervalMin,
  dayStart,
  dayEnd,
  now,
  range,
  onRangeChange,
  onCellClick,
  onEventClick,
  onZoneClick,
  intensity,
  selectedCell,
}: {
  rows: TimelineRow[];
  slots: number[];
  intervalMin: number;
  dayStart: number;
  dayEnd: number;
  now: number;
  range: [number, number] | null;
  onRangeChange: (r: [number, number] | null) => void;
  onCellClick: (c: CellClick) => void;
  onEventClick: (e: RiskEvent) => void;
  onZoneClick: (zoneId: string) => void;
  intensity: boolean;
  selectedCell?: string;
}) {
  const cellW = intervalMin === 30 ? 38 : intervalMin === 60 ? 64 : 30;
  const width = slots.length * cellW;
  const span = dayEnd - dayStart;
  const x = (t: number) => ((Math.min(Math.max(t, dayStart), dayEnd) - dayStart) / span) * width;
  const [drag, setDrag] = useState<{ a: number; b: number } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;

  useEffect(() => {
    const up = () => {
      const d = dragRef.current;
      if (!d) return;
      const lo = Math.min(d.a, d.b);
      const hi = Math.max(d.a, d.b);
      onRangeChange([slots[lo], slots[hi] + intervalMin * MIN]);
      setDrag(null);
    };
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, [slots, intervalMin, onRangeChange]);

  const inRange = (i: number) => {
    if (drag) return i >= Math.min(drag.a, drag.b) && i <= Math.max(drag.a, drag.b);
    return range ? slots[i] >= range[0] && slots[i] < range[1] : false;
  };
  const labelEvery = intervalMin === 30 ? 2 : 1;
  const showNow = now > dayStart && now < dayEnd;

  return (
    <div className="scroll-thin overflow-x-auto">
      <div className="inline-flex min-w-full">
        {/* Zone labels */}
        <div className="sticky left-0 z-10 w-40 shrink-0 border-r border-slate-200 bg-white sm:w-48">
          <div className="flex h-9 items-end px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Zone</div>
          {rows.map((r) => (
            <button key={r.zone.id} onClick={() => onZoneClick(r.zone.id)} className="flex h-12 w-full items-center gap-2 border-t border-slate-100 px-3 text-left hover:bg-slate-50" title="Open zone detail">
              <span className="rounded bg-slate-900 px-1 font-mono text-[10px] font-semibold text-white">{r.zone.code}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-slate-800">{r.zone.name}</span>
                <span className="block text-[11px] text-slate-500">
                  {!r.enabled ? 'Module not enabled' : `${r.events.length} event${r.events.length === 1 ? '' : 's'}`}
                </span>
              </span>
            </button>
          ))}
        </div>
        {/* Grid */}
        <div className="relative" style={{ width }}>
          <div className="flex h-9 select-none" title="Drag across the time axis to select a range">
            {slots.map((s, i) => (
              <div
                key={s}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setDrag({ a: i, b: i });
                }}
                onMouseEnter={() => drag && setDrag({ ...drag, b: i })}
                className={cn('relative flex cursor-col-resize items-end border-l border-slate-100 pb-1.5 pl-1 text-[11px] text-slate-500 tabular-nums', inRange(i) && 'bg-indigo-100/70 text-indigo-700')}
                style={{ width: cellW }}
              >
                {i % labelEvery === 0 ? fmtTime(s) : ''}
              </div>
            ))}
          </div>
          {rows.map((r) => (
            <div key={r.zone.id} className="relative h-12 border-t border-slate-100">
              <div className="flex h-9 pt-1.5">
                {r.cells.map((c, i) => {
                  const key = `${r.zone.id}|${c.start}`;
                  const exposureFrac = Math.min(1, c.exposureSec / (intervalMin * 60 * 0.5));
                  const opacity = intensity && c.state !== 'unavailable' && c.state !== 'future' && c.exposureSec > 0 ? 0.35 + exposureFrac * 0.65 : 1;
                  return (
                    <Tip key={c.start} content={<CellTip row={r} cell={c} />} className="block px-[1.5px]">
                      <button
                        onClick={() => c.state !== 'future' && onCellClick({ row: r, cell: c })}
                        aria-label={`${r.zone.name} ${fmtTime(c.start)}: ${c.state === 'future' ? 'not yet recorded' : RISK_META[c.state].label}`}
                        className={cn(
                          'block h-7 rounded-[4px] transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-indigo-500',
                          c.state === 'future' ? 'cursor-default border border-dashed border-slate-200 bg-white' : c.state === 'unavailable' ? 'hatch border border-slate-200' : RISK_META[c.state].dot,
                          c.state === 'normal' && 'bg-emerald-400/80',
                          inRange(i) && 'ring-2 ring-indigo-400/70',
                          selectedCell === key && 'ring-2 ring-slate-900',
                        )}
                        style={{ width: cellW - 3, opacity }}
                      >
                        {c.events.length > 1 && <span className="text-[10px] font-bold text-white">{c.events.length}</span>}
                      </button>
                    </Tip>
                  );
                })}
              </div>
              {/* exact event markers */}
              <div className="absolute inset-x-0 bottom-1 h-1.5">
                {r.events.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => onEventClick(e)}
                    title={`${e.id} · ${categoryName(e.category_id)} · ${fmtTime(e.start_timestamp)}–${e.end_timestamp ? fmtTime(e.end_timestamp) : 'now'}`}
                    className={cn('absolute h-1.5 min-w-[3px] rounded-full hover:h-2.5', e.severity === 'critical' ? 'bg-red-600' : 'bg-amber-500')}
                    style={{ left: x(e.start_timestamp), width: Math.max(3, x(eventEnd(e, now)) - x(e.start_timestamp)) }}
                  />
                ))}
              </div>
            </div>
          ))}
          {showNow && (
            <div className="pointer-events-none absolute top-0 bottom-0 z-[5] w-px bg-indigo-600" style={{ left: x(now) }}>
              <span className="absolute -top-0 -translate-x-1/2 rounded bg-indigo-600 px-1 text-[10px] font-semibold text-white">Now</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CellTip({ row, cell }: { row: TimelineRow; cell: TimelineCell }) {
  const head = `${row.zone.code} ${row.zone.name} · ${fmtTime(cell.start)}–${fmtTime(cell.end)}`;
  if (cell.state === 'future') return <div>{head}<br />Not yet recorded</div>;
  return (
    <div className="space-y-0.5">
      <div className="font-semibold">{head}</div>
      <div>Status: {RISK_META[cell.state].label}</div>
      {cell.events.slice(0, 4).map((e) => (
        <div key={e.id}>
          • {categoryName(e.category_id)} ({e.severity}, {fmtDuration(e.duration_seconds)})
        </div>
      ))}
      {cell.events.length > 4 && <div>+ {cell.events.length - 4} more</div>}
      {cell.unavailableMin > 0 && <div>Monitoring unavailable: {fmtMinutes(cell.unavailableMin)}</div>}
      {cell.exposureSec > 0 && <div>Ergonomic exposure: {fmtDuration(cell.exposureSec)}</div>}
      {cell.state === 'normal' && <div className="text-slate-300">No relevant event recorded.</div>}
    </div>
  );
}
