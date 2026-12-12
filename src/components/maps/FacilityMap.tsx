import type { Facility, StreamStatus, Zone } from '@/types';
import type { ZoneLiveStatus } from '@/utils/analytics';
import { CAMERAS } from '@/data/facilities';
import { RISK_META } from '@/utils/risk';
import { cn } from '@/utils/cn';

const STATE_GLYPH = { normal: '✓', warning: '▲', critical: '◆', unavailable: '⊘' } as const;

/**
 * Stylized interactive facility floor plan. Zones are SVG overlays colored by
 * their *current* status; cameras are clickable markers.
 */
export function FacilityMap({
  facility,
  zones,
  statuses,
  selectedZoneId,
  cameraStatus,
  onZoneClick,
  onCameraClick,
  showCameras = true,
}: {
  facility: Facility;
  zones: Zone[];
  statuses: Map<string, ZoneLiveStatus>;
  selectedZoneId?: string;
  cameraStatus: (id: string) => StreamStatus;
  onZoneClick: (id: string) => void;
  onCameraClick?: (id: string) => void;
  showCameras?: boolean;
}) {
  const { width, height, decor } = facility.layout;
  return (
    <svg viewBox={`0 0 ${width} ${height + 10}`} className="h-auto w-full select-none" role="group" aria-label={`${facility.name} floor plan`}>
      <defs>
        <pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="10" height="10" fill="#f1f5f9" />
          <line x1="0" y1="0" x2="0" y2="10" stroke="#cbd5e1" strokeWidth="4" />
        </pattern>
        <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e2e8f0" strokeWidth="0.6" />
        </pattern>
        <filter id="sel-shadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="2" stdDeviation="4" floodColor="#4f46e5" floodOpacity="0.35" />
        </filter>
      </defs>
      <rect x="4" y="4" width={width - 8} height={height - 8} rx="10" fill="url(#grid)" stroke="#cbd5e1" strokeWidth="2" />
      <g className="pointer-events-none" stroke="#94a3b8" fill="#e2e8f0" strokeWidth="1">
        {decor.map((d, i) =>
          d.kind === 'rect' ? (
            <rect key={i} x={d.x} y={d.y} width={d.w} height={d.h} rx="2" strokeDasharray={d.dashed ? '6 4' : undefined} fill={d.dashed ? 'none' : '#e2e8f0'} />
          ) : d.kind === 'line' ? (
            <line key={i} x1={d.x} y1={d.y} x2={d.x2} y2={d.y2} stroke="#eab308" strokeWidth="2" strokeDasharray="10 6" />
          ) : d.kind === 'circle' ? (
            <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="none" strokeDasharray="6 4" />
          ) : (
            <text key={i} x={d.x} y={d.y} fontSize="11" fill="#64748b" stroke="none" textAnchor="middle" letterSpacing="2">
              {d.label}
            </text>
          ),
        )}
      </g>
      {zones.map((z) => {
        const st = statuses.get(z.id);
        if (!st) return null;
        const meta = RISK_META[st.state];
        const sel = z.id === selectedZoneId;
        const { x, y, w, h } = z.shape;
        const unavailable = st.state === 'unavailable';
        const maxChars = Math.floor((w - 90) / 10.2);
        const name = z.name.length > maxChars ? z.name.slice(0, maxChars - 1) + '…' : z.name;
        const labelW = Math.min(w - 24, Math.max(62 + name.length * 10.2, 150));
        return (
          <g
            key={z.id}
            role="button"
            tabIndex={0}
            aria-label={`${z.code} ${z.name}: ${meta.label}. ${st.reason}`}
            aria-pressed={sel}
            onClick={() => onZoneClick(z.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onZoneClick(z.id))}
            className="group cursor-pointer outline-none"
            filter={sel ? 'url(#sel-shadow)' : undefined}
          >
            <rect x={x} y={y} width={w} height={h} rx="8" fill={unavailable ? 'url(#hatch)' : meta.hex} fillOpacity={unavailable ? 0.85 : 0.16} className="transition-all group-hover:fill-opacity-[0.28]" />
            {st.state === 'critical' && <rect x={x} y={y} width={w} height={h} rx="8" fill={meta.hex} className="zone-critical-pulse pointer-events-none" fillOpacity="0.3" />}
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx="8"
              fill="none"
              stroke={sel ? '#4f46e5' : meta.hex}
              strokeWidth={sel ? 4 : 2.5}
              strokeDasharray={unavailable ? '8 5' : undefined}
              className="group-focus-visible:stroke-indigo-500"
            />
            {/* label */}
            <g transform={`translate(${x + 12},${y + 12})`} className="pointer-events-none">
              <rect width={labelW} height="62" rx="8" fill="white" fillOpacity="0.96" stroke="#e2e8f0" />
              <rect x="9" y="9" width="34" height="22" rx="5" fill="#0f172a" />
              <text x="26" y="25" fontSize="14" fontWeight="700" fill="white" textAnchor="middle" fontFamily="JetBrains Mono, monospace">
                {z.code}
              </text>
              <text x="51" y="26" fontSize="18" fontWeight="600" fill="#0f172a">
                {name}
              </text>
              <text x="10" y="51" fontSize="15" fontWeight="600" fill={st.state === 'warning' ? '#b45309' : st.state === 'unavailable' ? '#475569' : meta.hex}>
                {STATE_GLYPH[st.state]} {meta.label}
                {st.ongoing.length > 0 ? ` · ${st.ongoing.length} active` : ''}
              </text>
            </g>
            {st.ongoing.length > 0 && (
              <g transform={`translate(${x + 12 + labelW + 16},${y + 28})`} className="pointer-events-none">
                <circle r="11" fill={meta.hex} opacity="0.35" className="pulse-ring" style={{ transformOrigin: 'center', transformBox: 'fill-box' }} />
                <circle r="9" fill={meta.hex} />
                <text y="4" fontSize="11" fontWeight="700" fill="white" textAnchor="middle">
                  {st.ongoing.length}
                </text>
              </g>
            )}
          </g>
        );
      })}
      {showCameras &&
        CAMERAS.filter((c) => c.facility_id === facility.id).map((c) => {
          const s = cameraStatus(c.id);
          return (
            <g
              key={c.id}
              transform={`translate(${c.position.x},${c.position.y})`}
              className={cn('cursor-pointer', !onCameraClick && 'pointer-events-none')}
              onClick={(e) => {
                e.stopPropagation();
                onCameraClick?.(c.id);
              }}
              role="button"
              aria-label={`Camera ${c.name} (${s})`}
            >
              <title>{`${c.name} · ${c.camera_identifier} · ${s}`}</title>
              <circle r="13" fill="white" stroke={s === 'offline' ? '#94a3b8' : s === 'degraded' ? '#f59e0b' : '#334155'} strokeWidth="1.5" />
              <rect x="-6" y="-4" width="9" height="8" rx="1.5" fill={s === 'offline' ? '#94a3b8' : '#334155'} />
              <path d="M3 -2 L7 -4 L7 4 L3 2 Z" fill={s === 'offline' ? '#94a3b8' : '#334155'} />
              {s === 'offline' && <line x1="-8" y1="-8" x2="8" y2="8" stroke="#64748b" strokeWidth="1.8" />}
              {s === 'online' && <circle cx="8" cy="-8" r="3" fill="#10b981" stroke="white" />}
            </g>
          );
        })}
    </svg>
  );
}
