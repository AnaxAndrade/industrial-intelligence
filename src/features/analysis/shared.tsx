import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, Pause, Play, RotateCcw } from 'lucide-react';
import type { AnalysisFinding, AnalysisRating, AnalysisReport, FootageAnalysis } from '@/types';
import { SceneSvg, makeScene } from '@/components/events/VideoPreview';
import { categoryName, moduleName } from '@/data/modules';
import { RISK_META } from '@/utils/risk';
import { RATING_META, RISK_THRESHOLDS, fmtClock } from '@/utils/footageAnalysis';
import { cn } from '@/utils/cn';

// ─── Thumbnails & badges ───────────────────────────────────────────────────────

/** Procedural still of the simulated scene, used when there is no real frame. */
export function SceneThumb({ seed, drift = 0.25, className }: { seed: number; drift?: number; className?: string }) {
  const scene = useMemo(() => makeScene(seed), [seed]);
  return (
    <div className={cn('relative aspect-video overflow-hidden rounded-md bg-slate-900', className)}>
      <SceneSvg seed={seed} scene={scene} drift={drift} scan={false} />
    </div>
  );
}

export function AnalysisThumb({ analysis, className }: { analysis: FootageAnalysis; className?: string }) {
  const { poster, sceneSeed } = analysis.source;
  if (poster) return <img src={poster} alt="" className={cn('aspect-video rounded-md bg-slate-900 object-cover', className)} />;
  return <SceneThumb seed={sceneSeed} className={className} />;
}

export function FindingThumb({ analysis, finding, className }: { analysis: FootageAnalysis; finding: AnalysisFinding; className?: string }) {
  if (finding.thumbnail) return <img src={finding.thumbnail} alt={`Frame at ${fmtClock(finding.startSec)}`} className={cn('aspect-video rounded-md bg-slate-900 object-cover', className)} />;
  return <SceneThumb seed={analysis.source.sceneSeed} drift={(finding.startSec % 20) / 20} className={className} />;
}

export const RATING_ICON: Record<AnalysisRating, typeof CheckCircle2> = { low: CheckCircle2, moderate: AlertTriangle, high: AlertTriangle, very_high: AlertOctagon };

export function RatingBadge({ rating, size = 'sm' }: { rating: AnalysisRating; size?: 'xs' | 'sm' }) {
  const m = RATING_META[rating];
  const Icon = RATING_ICON[rating];
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full border font-medium whitespace-nowrap', m.cls, size === 'xs' ? 'px-1.5 text-[11px]' : 'px-2 py-0.5 text-xs')}>
      <Icon className={size === 'xs' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      {m.label}
    </span>
  );
}

// ─── Playback ──────────────────────────────────────────────────────────────────

export interface Playback {
  videoRef: React.RefObject<HTMLVideoElement>;
  hasVideo: boolean;
  duration: number;
  time: number;
  playing: boolean;
  rate: number;
  setRate: (r: number) => void;
  setPlaying: (p: boolean) => void;
  syncTime: () => void;
  seek: (t: number) => void;
  toggle: () => void;
}

/**
 * Drives a real <video> element (uploads the browser can decode) or a virtual
 * clock for the simulated scene. Time updates are throttled to ~15 fps.
 */
export function usePlayback(duration: number, hasVideo: boolean): Playback {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const timeRef = useRef(0);
  const update = useCallback((t: number) => {
    if (Math.abs(t - timeRef.current) >= 1 / 15) {
      timeRef.current = t;
      setTime(t);
    }
  }, []);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      if (hasVideo) {
        const v = videoRef.current;
        if (v) update(v.currentTime);
      } else {
        const next = Math.min(duration, timeRef.current + ((now - last) / 1000) * rate);
        timeRef.current = next;
        setTime(next);
        if (next >= duration) {
          setPlaying(false);
          return;
        }
      }
      last = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, hasVideo, duration, rate, update]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = rate;
  }, [rate]);

  const seek = useCallback(
    (t: number) => {
      const c = Math.max(0, Math.min(duration, t));
      const v = videoRef.current;
      if (hasVideo && v) v.currentTime = c;
      timeRef.current = c;
      setTime(c);
    },
    [duration, hasVideo],
  );

  const toggle = useCallback(() => {
    if (hasVideo) {
      const v = videoRef.current;
      if (!v) return;
      if (v.paused) {
        if (v.ended) v.currentTime = 0;
        v.play().catch(() => setPlaying(false));
      } else v.pause();
      return;
    }
    setPlaying((p) => {
      if (!p && timeRef.current >= duration) {
        timeRef.current = 0;
        setTime(0);
      }
      return !p;
    });
  }, [duration, hasVideo]);

  const syncTime = useCallback(() => {
    const v = videoRef.current;
    if (v) {
      timeRef.current = v.currentTime;
      setTime(v.currentTime);
    }
  }, []);

  return { videoRef, hasVideo, duration, time, playing, rate, setRate, setPlaying, syncTime, seek, toggle };
}

export const activeAt = (findings: AnalysisFinding[], t: number) => findings.filter((f) => t >= f.startSec && t <= f.endSec);

// ─── Player ────────────────────────────────────────────────────────────────────

export function FootagePlayer({ analysis, pb, findings }: { analysis: FootageAnalysis; pb: Playback; findings: AnalysisFinding[] }) {
  const { source } = analysis;
  const scene = useMemo(() => makeScene(source.sceneSeed), [source.sceneSeed]);
  const active = activeAt(findings, pb.time);
  const worst = active.some((f) => f.severity === 'critical') ? 'critical' : active.length ? 'warning' : null;
  const long = pb.duration >= 3600;

  return (
    <div
      className={cn(
        'relative aspect-video w-full overflow-hidden rounded-lg bg-slate-950 ring-2 transition-shadow select-none',
        worst === 'critical' ? 'ring-red-500' : worst === 'warning' ? 'ring-amber-400' : 'ring-transparent',
      )}
    >
      {pb.hasVideo ? (
        <video
          ref={pb.videoRef}
          src={source.objectUrl ?? undefined}
          playsInline
          preload="auto"
          onClick={pb.toggle}
          onPlay={() => pb.setPlaying(true)}
          onPause={() => {
            pb.setPlaying(false);
            pb.syncTime();
          }}
          onSeeked={pb.syncTime}
          className="absolute inset-0 h-full w-full cursor-pointer object-contain"
        />
      ) : (
        <button onClick={pb.toggle} className="absolute inset-0 h-full w-full cursor-pointer" aria-label={pb.playing ? 'Pause' : 'Play'}>
          <SceneSvg seed={source.sceneSeed} scene={scene} drift={(pb.time % 20) / 20} />
        </button>
      )}

      <div className="pointer-events-none absolute top-2 left-2 flex max-w-[70%] flex-col items-start gap-1">
        <span className="max-w-full truncate rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">{source.fileName}</span>
        {active.slice(0, 3).map((f) => (
          <span key={f.id} className={cn('fade-in inline-flex max-w-full items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-white shadow', f.severity === 'critical' ? 'bg-red-600/95' : 'bg-amber-500/95')}>
            {f.severity === 'critical' ? <AlertOctagon className="h-3 w-3 shrink-0" /> : <AlertTriangle className="h-3 w-3 shrink-0" />}
            <span className="truncate">
              {f.id} · {categoryName(f.category_id)} · {f.subject}
            </span>
            <span className="font-mono font-normal opacity-90">{Math.round(f.confidence * 100)}%</span>
          </span>
        ))}
        {active.length > 3 && <span className="rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-slate-200">+{active.length - 3} more active</span>}
      </div>
      <div className="pointer-events-none absolute top-2 right-2">
        <span className="rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-amber-300 uppercase">{pb.hasVideo ? 'Simulated analysis' : 'Simulated footage'}</span>
      </div>

      <div className="no-print absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/80 to-transparent px-2.5 pt-8 pb-2 text-white">
        <button onClick={pb.toggle} aria-label={pb.playing ? 'Pause' : 'Play'} className="rounded p-1 hover:bg-white/15">
          {pb.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button onClick={() => pb.seek(0)} aria-label="Restart" className="rounded p-1 hover:bg-white/15">
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <span className="font-mono text-[11px] tabular-nums">
          {fmtClock(pb.time, long)} / {fmtClock(pb.duration, long)}
        </span>
        <span className="flex-1" />
        <div className="flex overflow-hidden rounded border border-white/20 text-[10px] font-semibold">
          {[1, 2, 4].map((r) => (
            <button key={r} onClick={() => pb.setRate(r)} aria-pressed={pb.rate === r} className={cn('px-1.5 py-0.5', pb.rate === r ? 'bg-white/25' : 'hover:bg-white/10')}>
              {r}×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Timeline (risk score area + finding lanes + playhead) ─────────────────────

const LABEL_W = 'w-[88px]';

export function AnalysisTimeline({ analysis, report, pb, onSelect }: { analysis: FootageAnalysis; report: AnalysisReport; pb: Playback; onSelect: (f: AnalysisFinding) => void }) {
  const D = pb.duration || 1;
  const trackRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const long = D >= 3600;
  const pct = (t: number) => `${(Math.max(0, Math.min(D, t)) / D) * 100}%`;

  const { area, line } = useMemo(() => {
    const pts = report.riskSeries.map((p) => [(p.t / D) * 1000, 100 - p.score] as const);
    const l = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
    return { line: l, area: `${l}L1000,100L0,100Z` };
  }, [report.riskSeries, D]);

  const timeFromEvent = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r) return 0;
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * D;
  };
  const scoreAt = (t: number) => {
    const s = report.riskSeries;
    const i = Math.min(s.length - 1, Math.max(0, Math.round((t / D) * (s.length - 1))));
    return s[i]?.score ?? 0;
  };

  const lanes = analysis.modules.map((m) => ({ module: m, items: report.findings.filter((f) => f.module_id === m) }));
  const hoverActive = hover !== null ? activeAt(report.findings, hover) : [];

  return (
    <div className="select-none">
      <div className="flex gap-3">
        <div className={cn(LABEL_W, 'shrink-0 text-xs text-slate-500')}>
          <div className="flex h-16 flex-col justify-center">
            <span className="font-medium text-slate-700">Risk score</span>
            <span className="text-[11px]">0–100</span>
          </div>
          {lanes.map((l) => (
            <div key={l.module} className="mt-1.5 flex h-7 items-center justify-between font-medium text-slate-700">
              {moduleName(l.module)}
              <span className="text-[11px] font-normal text-slate-400 tabular-nums">{l.items.length}</span>
            </div>
          ))}
        </div>

        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Footage timeline"
          aria-valuemin={0}
          aria-valuemax={Math.round(D)}
          aria-valuenow={Math.round(pb.time)}
          aria-valuetext={fmtClock(pb.time, long)}
          className="relative min-w-0 flex-1 cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          onMouseMove={(e) => setHover(timeFromEvent(e.clientX))}
          onMouseLeave={() => setHover(null)}
          onClick={(e) => pb.seek(timeFromEvent(e.clientX))}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') pb.seek(pb.time + 5);
            else if (e.key === 'ArrowLeft') pb.seek(pb.time - 5);
            else if (e.key === ' ') pb.toggle();
            else return;
            e.preventDefault();
          }}
        >
          {/* Risk score area */}
          <div className="relative h-16 rounded bg-slate-50">
            <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
              {(['warning', 'critical'] as const).map((k) => (
                <line key={k} x1="0" x2="1000" y1={100 - RISK_THRESHOLDS[k]} y2={100 - RISK_THRESHOLDS[k]} stroke={RISK_META[k].hex} strokeWidth="1" strokeDasharray="4 4" opacity="0.6" vectorEffect="non-scaling-stroke" />
              ))}
              <path d={area} fill="#4f46e5" opacity="0.12" />
              <path d={line} fill="none" stroke="#4f46e5" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            <span className="absolute right-1 text-[9px] font-medium text-amber-700" style={{ bottom: `${RISK_THRESHOLDS.warning}%` }}>
              Warning {RISK_THRESHOLDS.warning}
            </span>
            <span className="absolute right-1 text-[9px] font-medium text-red-700" style={{ bottom: `${RISK_THRESHOLDS.critical}%` }}>
              Critical {RISK_THRESHOLDS.critical}
            </span>
          </div>

          {/* Finding lanes */}
          {lanes.map((l) => (
            <div key={l.module} className="relative mt-1.5 h-7 rounded bg-slate-100/80">
              {l.items.map((f) => (
                <button
                  key={f.id}
                  title={`${f.id} · ${categoryName(f.category_id)} · ${fmtClock(f.startSec, long)}–${fmtClock(f.endSec, long)} · ${f.severity}`}
                  aria-label={`${f.id} ${categoryName(f.category_id)}, ${f.severity}, at ${fmtClock(f.startSec, long)}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(f);
                  }}
                  className="absolute top-1 bottom-1 min-w-[6px] rounded-[3px] ring-2 ring-white transition hover:-translate-y-px hover:shadow"
                  style={{ left: pct(f.startSec), width: `${((f.endSec - f.startSec) / D) * 100}%`, background: RISK_META[f.severity].hex }}
                />
              ))}
            </div>
          ))}

          {/* Playhead */}
          <div className="pointer-events-none absolute -top-1 bottom-0 w-0.5 -translate-x-1/2 bg-indigo-600" style={{ left: pct(pb.time) }}>
            <span className="absolute -top-0.5 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-indigo-600 ring-2 ring-white" />
          </div>

          {/* Hover crosshair + tooltip */}
          {hover !== null && (
            <>
              <div className="pointer-events-none absolute top-0 bottom-0 w-px bg-slate-400" style={{ left: pct(hover) }} />
              <div
                className="pointer-events-none absolute -top-2 z-10 rounded-lg bg-slate-900 px-2 py-1 text-[11px] whitespace-nowrap text-slate-100 shadow-lg"
                style={{ left: pct(hover), transform: `translate(${hover / D > 0.75 ? '-100%' : hover / D < 0.25 ? '0' : '-50%'}, -100%)` }}
              >
                <span className="font-mono">{fmtClock(hover, long)}</span> · Risk {scoreAt(hover)}
                {hoverActive.length > 0 && <span className="text-slate-300"> · {hoverActive.map((f) => categoryName(f.category_id)).slice(0, 2).join(', ')}{hoverActive.length > 2 ? '…' : ''}</span>}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Time axis */}
      <div className="mt-1 flex gap-3">
        <div className={cn(LABEL_W, 'shrink-0')} />
        <div className="relative h-4 min-w-0 flex-1 text-[10px] text-slate-400 tabular-nums">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <span key={f} className="absolute" style={{ left: `${f * 100}%`, transform: `translateX(${f === 0 ? '0' : f === 1 ? '-100%' : '-50%'})` }}>
              {fmtClock(f * D, long)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
