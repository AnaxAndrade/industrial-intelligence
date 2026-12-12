import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, VideoOff, Maximize2, FileX2, Volume2 } from 'lucide-react';
import type { Camera, RiskEvent } from '@/types';
import { mulberry32 } from '@/data/generator';
import { categoryName } from '@/data/modules';
import { fmtDuration, fmtTimeSec } from '@/utils/time';
import { eventDuration } from '@/utils/analytics';
import { useNow } from '@/hooks/useData';
import { cn } from '@/utils/cn';

/**
 * Simulated video player. Renders a procedurally generated "camera frame" —
 * no real camera stream or video file is used.
 */
export function VideoPreview({
  camera,
  event,
  mode,
  offline,
  className,
  compact,
  onExpand,
}: {
  camera: Camera;
  event?: RiskEvent;
  mode: 'live' | 'recorded';
  offline?: boolean;
  className?: string;
  compact?: boolean;
  onExpand?: () => void;
}) {
  const now = useNow();
  const [playing, setPlaying] = useState(mode === 'live');
  const [progress, setProgress] = useState(0);
  const total = event ? Math.max(8, eventDuration(event, now) + 10) : 60;

  useEffect(() => {
    setProgress(0);
    setPlaying(mode === 'live');
  }, [event?.id, camera.id, mode]);
  useEffect(() => {
    if (!playing || mode === 'live') return;
    const t = setInterval(() => setProgress((p) => (p >= 1 ? 0 : p + 0.25 / total)), 250);
    return () => clearInterval(t);
  }, [playing, total, mode]);

  const seed = event?.seed ?? hashCam(camera.id);
  const scene = useMemo(() => makeScene(seed), [seed]);
  const missing = mode === 'recorded' && event && !event.evidence_url;

  if (offline) {
    return (
      <Frame className={className}>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[repeating-linear-gradient(45deg,#1e293b_0_6px,#0f172a_6px_12px)] text-slate-400">
          <VideoOff className="h-6 w-6" />
          <span className="text-xs font-medium">No signal — camera offline</span>
          <span className="text-[10px] text-slate-500">Last frame {fmtTimeSec(camera.last_seen_at)}</span>
        </div>
        <Overlay camera={camera} live={false} />
      </Frame>
    );
  }
  if (missing) {
    return (
      <Frame className={className}>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-800 text-slate-400">
          <FileX2 className="h-6 w-6" />
          <span className="text-xs font-medium">Video evidence unavailable</span>
          <span className="max-w-[80%] text-center text-[10px] text-slate-500">The clip was not retained (recorder buffer overwritten). Event metadata is still available.</span>
        </div>
        <Overlay camera={camera} live={false} />
      </Frame>
    );
  }

  const t = mode === 'live' ? now : (event?.start_timestamp ?? now) - 5000 + progress * total * 1000;
  const activeBox = event && (mode === 'live' ? event.end_timestamp === null : progress * total >= 4 && progress * total <= total - 4);
  const sevColor = event?.severity === 'critical' ? '#ef4444' : '#f59e0b';
  const drift = mode === 'live' ? ((now / 1000) % 20) / 20 : progress;
  const px = scenePersonX(scene, drift);

  return (
    <Frame className={className}>
      <SceneSvg seed={seed} scene={scene} drift={drift} scan={!compact}>
        {activeBox && (
          <g>
            <rect x={px - 14} y={scene.personY - 40} width="28" height="56" fill="none" stroke={sevColor} strokeWidth="1.5" />
            <rect x={px - 14} y={scene.personY - 49} width={Math.min(160, 8 + (categoryName(event!.category_id).length + 5) * 3.7)} height="9" fill={sevColor} />
            <text x={px - 11} y={scene.personY - 42.5} fontSize="6" fill="white" fontFamily="monospace">
              {categoryName(event!.category_id)} {Math.round(event!.confidence * 100)}%
            </text>
          </g>
        )}
      </SceneSvg>
      <Overlay camera={camera} live={mode === 'live'} time={t} />
      {mode === 'recorded' && !compact && (
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/80 to-transparent px-2.5 pt-6 pb-2 text-white">
          <button onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'} className="rounded p-1 hover:bg-white/15">
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(e) => setProgress(Number(e.target.value) / 1000)}
            aria-label="Seek"
            className="h-1 flex-1 cursor-pointer accent-indigo-400"
          />
          <span className="font-mono text-[10px] tabular-nums">
            {fmtDuration(progress * total)} / {fmtDuration(total)}
          </span>
          <Volume2 className="h-3.5 w-3.5 opacity-50" />
          {onExpand && (
            <button onClick={onExpand} aria-label="Open full footage" className="rounded p-1 hover:bg-white/15">
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </Frame>
  );
}

function Frame({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('relative aspect-video w-full overflow-hidden rounded-lg bg-slate-900 select-none', className)}>{children}</div>;
}

function Overlay({ camera, live, time }: { camera: Camera; live: boolean; time?: number }) {
  return (
    <>
      <div className="absolute top-2 left-2 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">{camera.camera_identifier}</div>
      <div className="absolute top-2 right-2 flex items-center gap-1">
        <span className="rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-amber-300 uppercase">Simulated</span>
        {live ? (
          <span className="flex items-center gap-1 rounded bg-red-600/90 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-white">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE
          </span>
        ) : (
          <span className="rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-slate-200">REC</span>
        )}
      </div>
      {time !== undefined && <div className="absolute top-7 left-2 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">{fmtTimeSec(time)}</div>}
    </>
  );
}

function hashCam(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export type Scene = ReturnType<typeof makeScene>;
export const scenePersonX = (scene: Scene, drift: number) => scene.personX + Math.sin(drift * Math.PI * 2) * 18;

/** Procedurally drawn camera scene (warehouse floor, racking, worker, optional forklift). */
export function SceneSvg({ seed, scene, drift, scan = true, children }: { seed: number; scene: Scene; drift: number; scan?: boolean; children?: React.ReactNode }) {
  const px = scenePersonX(scene, drift);
  return (
    <svg viewBox="0 0 320 180" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`bg${seed}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={scene.wall} />
          <stop offset="1" stopColor="#0b1220" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={`url(#bg${seed})`} />
      <polygon points="0,180 320,180 240,95 80,95" fill="#1f2937" opacity="0.9" />
      {[0.2, 0.4, 0.6, 0.8].map((f) => (
        <line key={f} x1={80 + 160 * f} y1="95" x2={320 * f * 1.25 - 40} y2="180" stroke="#334155" strokeWidth="0.6" />
      ))}
      {[110, 130, 155].map((y) => (
        <line key={y} x1="0" y1={y} x2="320" y2={y} stroke="#334155" strokeWidth="0.5" />
      ))}
      <line x1="40" y1="180" x2="120" y2="95" stroke="#eab308" strokeWidth="1.2" strokeDasharray="4 3" opacity="0.7" />
      {scene.shelves.map((s, i) => (
        <g key={i}>
          <rect x={s.x} y={s.y} width={s.w} height={s.h} fill="#334155" />
          {[0.33, 0.66].map((f) => (
            <line key={f} x1={s.x} x2={s.x + s.w} y1={s.y + s.h * f} y2={s.y + s.h * f} stroke="#475569" />
          ))}
        </g>
      ))}
      {scene.vehicle && (
        <g transform={`translate(${scene.vehicleX - drift * 30},118)`}>
          <rect width="44" height="22" rx="2" fill="#ca8a04" />
          <rect x="30" y="-16" width="3" height="38" fill="#a16207" />
          <circle cx="10" cy="24" r="5" fill="#111827" />
          <circle cx="34" cy="24" r="5" fill="#111827" />
        </g>
      )}
      <g transform={`translate(${px},${scene.personY})`}>
        <circle cx="0" cy="-30" r="5.5" fill="#cbd5e1" />
        <rect x="-6" y="-24" width="12" height="20" rx="4" fill={scene.vest} />
        <rect x="-5" y="-4" width="4" height="16" fill="#64748b" />
        <rect x="1" y="-4" width="4" height="16" fill="#64748b" />
      </g>
      {children}
      {scan && <rect className="scanline" x="0" y="0" width="320" height="40" fill="white" opacity="0.035" />}
    </svg>
  );
}

export function makeScene(seed: number) {
  const r = mulberry32(seed);
  const walls = ['#1e293b', '#1c2635', '#22303f', '#1a2433', '#26303d'];
  const vests = ['#f97316', '#eab308', '#84cc16', '#38bdf8'];
  const shelves = Array.from({ length: 2 + Math.floor(r() * 3) }, () => {
    const x = r() * 260;
    return { x, y: 40 + r() * 20, w: 30 + r() * 40, h: 50 + r() * 15 };
  });
  return {
    wall: walls[Math.floor(r() * walls.length)],
    vest: vests[Math.floor(r() * vests.length)],
    shelves,
    personX: 90 + r() * 140,
    personY: 135 + r() * 20,
    vehicle: r() > 0.5,
    vehicleX: 180 + r() * 80,
  };
}
