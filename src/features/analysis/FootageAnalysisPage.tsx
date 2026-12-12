import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, ChevronDown, ClipboardList, CloudUpload, FileVideo, Gauge, Lightbulb, Loader2, Lock, ScanSearch, Timer, X } from 'lucide-react';
import type { AnalysisSensitivity, FootageAnalysis, FootageSource, ModuleId } from '@/types';
import { useAnalysisStore } from '@/stores/analysisStore';
import { ACTIVE_MODULES } from '@/data/modules';
import { TASK_SUGGESTIONS } from '@/data/footageSamples';
import { SENSITIVITY, fmtBytes, stagePlan, stageProgress } from '@/utils/footageAnalysis';
import { readVideoMeta } from '@/utils/video';
import { fmtDate, fmtDuration, fmtTimeSec } from '@/utils/time';
import { Card, CardHeader, EmptyState, PageHeader, Segmented } from '@/components/common/ui';
import { DemoBadge, moduleIcon } from '@/components/common/Badges';
import { InfoTip } from '@/components/common/Tip';
import { AnalysisThumb, RatingBadge, SceneThumb } from './shared';
import { cn } from '@/utils/cn';

const MAX_BYTES = 2 * 1024 ** 3;
const VIDEO_EXT = /\.(mp4|m4v|mov|webm|avi|mkv|mpg|mpeg|wmv)$/i;

const MODULE_CHECKS: Record<string, string> = {
  safety: 'PPE, forklift–pedestrian proximity, machine guarding, restricted areas, falls and slips.',
  ergonomics: 'Lifting posture, bending, reaching and repetition, with REBA / RULA scoring by body region.',
};

interface Draft {
  source: FootageSource;
  title: string;
  task: string;
  modules: ModuleId[];
  sensitivity: AnalysisSensitivity;
}

const titleFromFile = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase()) || 'Uploaded footage';

export function FootageAnalysisPage() {
  const navigate = useNavigate();
  const start = useAnalysisStore((s) => s.start);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pendingUrl = useRef<string | null>(null);

  // Release a selected-but-not-analyzed file when leaving the page
  useEffect(() => () => {
    if (pendingUrl.current) URL.revokeObjectURL(pendingUrl.current);
  }, []);

  const newDraft = (source: FootageSource): Draft => ({
    source,
    title: titleFromFile(source.fileName),
    task: '',
    modules: ACTIVE_MODULES.map((m) => m.id),
    sensitivity: 'standard',
  });

  const discard = () => {
    if (pendingUrl.current) URL.revokeObjectURL(pendingUrl.current);
    pendingUrl.current = null;
    setDraft(null);
    setError(null);
  };

  const onFile = async (file: File) => {
    setError(null);
    if (!file.type.startsWith('video/') && !VIDEO_EXT.test(file.name)) {
      setError(`“${file.name}” is not a video file. Use MP4, MOV, WebM, AVI or MKV.`);
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`“${file.name}” is ${fmtBytes(file.size)}. The limit is 2 GB per file. Trim the recording or split it into shorter clips.`);
      return;
    }
    discard();
    const url = URL.createObjectURL(file);
    pendingUrl.current = url;
    setReading(file.name);
    const meta = await readVideoMeta(url);
    if (pendingUrl.current !== url) return; // replaced or discarded meanwhile
    const estimated = meta.durationSec === null;
    const source: FootageSource = {
      kind: 'upload',
      fileName: file.name,
      sizeBytes: file.size,
      mimeType: file.type || 'video/*',
      durationSec: meta.durationSec ?? Math.max(10, Math.min(3600, file.size / 1.2e6)),
      durationEstimated: estimated,
      width: meta.width,
      height: meta.height,
      objectUrl: url,
      previewable: meta.previewable,
      poster: meta.poster,
      sceneSeed: (file.size ^ file.name.length * 2654435761) >>> 0,
    };
    setReading(null);
    setDraft(newDraft(source));
  };

  const problems = useMemo(() => {
    if (!draft) return [];
    const p: string[] = [];
    if (!draft.title.trim()) p.push('Give the analysis a name.');
    if (!draft.modules.length) p.push('Select at least one module to analyze.');
    return p;
  }, [draft]);

  const submit = () => {
    if (!draft || problems.length) return;
    const id = start({
      title: draft.title.trim(),
      source: draft.source,
      task: draft.task.trim(),
      modules: draft.modules,
      sensitivity: draft.sensitivity,
    });
    pendingUrl.current = null; // now owned by the analysis
    setDraft(null);
    navigate(`/analysis/${id}`);
  };

  return (
    <div>
      <PageHeader
        title="Footage Analysis"
        meta={<DemoBadge />}
        subtitle="Upload recorded footage to get a safety and ergonomics risk assessment of what happened on camera."
      />
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="min-w-0 space-y-4 xl:col-span-7">
          {draft ? (
            <SetupCard draft={draft} setDraft={setDraft} problems={problems} onCancel={discard} onSubmit={submit} onReplace={onFile} />
          ) : (
            <>
              <UploadCard reading={reading} error={error} onFile={onFile} />
              <IncludedCard />
            </>
          )}
        </div>
        <div className="min-w-0 xl:col-span-5">
          <RecentAnalyses />
        </div>
      </div>
    </div>
  );
}

// ─── Step 1: add footage ───────────────────────────────────────────────────────

function UploadCard({ reading, error, onFile }: { reading: string | null; error: string | null; onFile: (f: File) => void }) {
  const [dragging, setDragging] = useState(false);
  return (
    <Card>
      <CardHeader title="New analysis" subtitle="Step 1 of 2 · Add footage" />
      <div className="px-4 pb-4">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) onFile(f);
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition focus-within:ring-2 focus-within:ring-indigo-300',
            dragging ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50',
          )}
        >
          <input
            type="file"
            accept="video/*,.mp4,.m4v,.mov,.webm,.avi,.mkv"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = '';
            }}
          />
          {reading ? (
            <>
              <Loader2 className="mb-3 h-7 w-7 animate-spin text-indigo-600" />
              <p className="text-sm font-medium text-slate-800">Reading “{reading}”…</p>
              <p className="mt-1 text-xs text-slate-500">Checking duration, resolution and whether the browser can play it.</p>
            </>
          ) : (
            <>
              <span className="mb-3 rounded-full bg-white p-3 shadow-sm ring-1 ring-slate-200">
                <CloudUpload className="h-6 w-6 text-indigo-600" />
              </span>
              <p className="text-sm font-medium text-slate-800">
                Drag and drop a video here, or <span className="text-indigo-600 underline-offset-2 hover:underline">browse your files</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">MP4, MOV, WebM, AVI or MKV · up to 2 GB · one camera angle per file works best</p>
            </>
          )}
        </label>
        {error && (
          <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}

        <p className="mt-4 flex items-start gap-2 text-xs text-slate-500">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Footage stays in this browser. In this prototype nothing is uploaded and no AI model runs: the assessment is simulated demo data.
        </p>
      </div>
    </Card>
  );
}

function IncludedCard() {
  const items = [
    { icon: ScanSearch, title: 'Time-stamped findings', body: 'Each risk situation with its moment in the video, severity, AI confidence and measurements.' },
    { icon: Gauge, title: 'Risk score and timeline', body: 'An overall 0–100 score and how risk rises and falls across the recording.' },
    { icon: ClipboardList, title: 'Safety and ergonomic assessment', body: 'Safety rule checks and PPE compliance, plus REBA / RULA scores and load by body region.' },
    { icon: Lightbulb, title: 'Corrective actions', body: 'Prioritized recommendations, ordered by the hierarchy of controls.' },
  ];
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="report-includes"
        className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
      >
        <span>
          <span className="block text-sm font-semibold text-slate-900">What the report includes</span>
          {!open && <span className="block text-xs text-slate-500">Findings, risk score, safety and ergonomic assessment, corrective actions</span>}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} />
      </button>
      <ul id="report-includes" hidden={!open} className="grid gap-x-4 gap-y-3 px-4 pb-4 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.title} className="flex gap-2.5">
            <i.icon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <span>
              <span className="block text-sm font-medium text-slate-800">{i.title}</span>
              <span className="block text-xs text-slate-500">{i.body}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ─── Step 2: set up the analysis ───────────────────────────────────────────────

function Field({ label, children, hint, className }: { label: string; children: React.ReactNode; hint?: React.ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

function SetupCard({
  draft,
  setDraft,
  problems,
  onCancel,
  onSubmit,
  onReplace,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  problems: string[];
  onCancel: () => void;
  onSubmit: () => void;
  onReplace: (f: File) => void;
}) {
  const [tried, setTried] = useState(false);
  const { source } = draft;
  const upd = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const etaSec = Math.round(stagePlan(draft).reduce((s, x) => s + x.ms, 0) / 1000);

  return (
    <Card>
      <CardHeader title="New analysis" subtitle="Step 2 of 2 · Describe the footage and choose what to assess" actions={<button className="btn-ghost text-xs" onClick={onCancel}><X className="h-3.5 w-3.5" /> Cancel</button>} />
      <div className="space-y-4 px-4 pb-4">
        {/* File summary */}
        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
          {source.poster ? <img src={source.poster} alt="" className="aspect-video w-32 shrink-0 rounded-md bg-slate-900 object-cover" /> : <SceneThumb seed={source.sceneSeed} className="w-32 shrink-0" />}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-800">
              <FileVideo className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="truncate">{source.fileName}</span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              {source.durationEstimated ? '~' : ''}
              {fmtDuration(source.durationSec)} · {fmtBytes(source.sizeBytes)}
              {source.width && source.height ? ` · ${source.width}×${source.height}` : ''}
              {source.kind === 'sample' && ' · sample clip'}
            </div>
          </div>
          <label className="btn-secondary shrink-0 cursor-pointer text-xs">
            Replace
            <input
              type="file"
              accept="video/*,.mp4,.m4v,.mov,.webm,.avi,.mkv"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onReplace(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {source.kind === 'upload' && !source.previewable && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            This browser can't decode the video (common with HEVC / H.265 .mov files), so the report will show a simulated view instead of your footage
            {source.durationEstimated ? ', and the duration is estimated from the file size' : ''}. Converting to H.264 MP4 gives full playback and evidence frames.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Analysis name" className="sm:col-span-2">
            <input className="input w-full" value={draft.title} maxLength={90} onChange={(e) => upd({ title: e.target.value })} />
          </Field>
          <Field label="Work task (optional)" className="sm:col-span-2" hint="What the workers are doing. It focuses the assessment on the risks typical for that task.">
            <input className="input w-full" list="task-suggestions" value={draft.task} placeholder="e.g. Manual palletizing" maxLength={120} onChange={(e) => upd({ task: e.target.value })} />
            <datalist id="task-suggestions">
              {TASK_SUGGESTIONS.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </Field>
        </div>

        <div>
          <div className="mb-1.5 text-xs font-medium text-slate-600">Assess for</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {ACTIVE_MODULES.map((m) => {
              const Icon = moduleIcon(m.id);
              const on = draft.modules.includes(m.id);
              return (
                <label key={m.id} className={cn('flex cursor-pointer gap-3 rounded-lg border p-3 transition', on ? 'border-indigo-300 bg-indigo-50/50 ring-1 ring-indigo-200' : 'border-slate-200 hover:border-slate-300')}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => upd({ modules: on ? draft.modules.filter((x) => x !== m.id) : ACTIVE_MODULES.map((x) => x.id).filter((x) => x === m.id || draft.modules.includes(x)) })}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600"
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                      <Icon className="h-4 w-4 text-slate-500" /> {m.name}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">{MODULE_CHECKS[m.id]}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
            Detection sensitivity
            <InfoTip content="Sets the minimum AI confidence for a detection to be reported. It does not change how severe a finding is." />
          </div>
          <Segmented<AnalysisSensitivity>
            value={draft.sensitivity}
            onChange={(sensitivity) => upd({ sensitivity })}
            options={(Object.keys(SENSITIVITY) as AnalysisSensitivity[]).map((k) => ({ value: k, label: SENSITIVITY[k].label }))}
          />
          <p className="mt-1 text-[11px] text-slate-500">{SENSITIVITY[draft.sensitivity].hint}</p>
        </div>

        {tried && problems.length > 0 && (
          <ul role="alert" className="space-y-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <span className="flex items-center gap-1.5 text-xs text-slate-500">
            <Timer className="h-3.5 w-3.5" /> Takes about {etaSec} s (simulated). You can leave this page while it runs.
          </span>
          <button
            className="btn-primary"
            onClick={() => {
              setTried(true);
              onSubmit();
            }}
          >
            <ScanSearch className="h-4 w-4" /> Start analysis
          </button>
        </div>
      </div>
    </Card>
  );
}

// ─── History ───────────────────────────────────────────────────────────────────

function RecentAnalyses() {
  const analyses = useAnalysisStore((s) => s.analyses);
  return (
    <Card>
      <CardHeader title="Past analyses" subtitle={`${analyses.length} in this session`} />
      <div className="space-y-2 px-3 pb-3">
        {analyses.length === 0 && <EmptyState icon={FileVideo} title="No analyses yet" body="Upload a video to create your first assessment." />}
        {analyses.map((a) => (
          <AnalysisRow key={a.id} a={a} />
        ))}
      </div>
    </Card>
  );
}

export function AnalysisRow({ a }: { a: FootageAnalysis }) {
  const stages = stagePlan(a);
  const prog = stageProgress(stages, a.elapsedMs);
  const processing = a.status === 'processing';
  return (
    <Link to={`/analysis/${a.id}`} className="group flex gap-3 rounded-lg border border-slate-200 p-2.5 transition hover:border-slate-300 hover:bg-slate-50">
      <AnalysisThumb analysis={a} className="w-28 shrink-0 self-start" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span className="truncate text-sm font-medium text-slate-800 group-hover:text-indigo-700">{a.title}</span>
          <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-indigo-500" />
        </div>
        {a.task && <div className="truncate text-xs text-slate-500">{a.task}</div>}
        <div className="truncate text-[11px] text-slate-400">
          {a.id} · {fmtDate(a.createdAt)} {fmtTimeSec(a.createdAt).slice(0, 5)} · {fmtDuration(a.source.durationSec)} · {a.createdBy}
        </div>
        {processing ? (
          <div className="mt-1.5">
            <div className="flex items-center justify-between text-[11px] text-indigo-700">
              <span className="flex items-center gap-1 truncate">
                <Loader2 className="h-3 w-3 animate-spin" /> {stages[prog.index].label}
              </span>
              <span className="tabular-nums">{Math.round((a.elapsedMs / a.totalMs) * 100)}%</span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-indigo-500 transition-[width]" style={{ width: `${(a.elapsedMs / a.totalMs) * 100}%` }} />
            </div>
          </div>
        ) : (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <RatingBadge rating={a.report.rating} size="xs" />
            <span className="text-xs text-slate-500 tabular-nums">
              Score {a.report.score} · {a.report.findings.length} finding{a.report.findings.length === 1 ? '' : 's'}
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
