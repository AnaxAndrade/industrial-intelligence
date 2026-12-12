import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleMinus,
  CircleX,
  FileSpreadsheet,
  FileVideo,
  HardHat,
  Info,
  Loader2,
  PersonStanding,
  Play,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import type { AnalysisFinding, FootageAnalysis, ModuleId, Severity } from '@/types';
import { useAnalysisStore } from '@/stores/analysisStore';
import { CATEGORY_BY_ID, categoryName, moduleName } from '@/data/modules';
import {
  PRIORITY_META,
  RATING_BANDS,
  RATING_META,
  REGION_LEVEL_LABEL,
  SENSITIVITY,
  fmtBytes,
  fmtClock,
  rebaLevel,
  rulaLevel,
  stagePlan,
  stageProgress,
} from '@/utils/footageAnalysis';
import { downloadCsv } from '@/utils/csv';
import { RISK_META } from '@/utils/risk';
import { fmtDate, fmtDateTime, fmtDuration, fmtTime } from '@/utils/time';
import { Card, CardHeader, EmptyState, KV, MetricCard, PageHeader, Segmented } from '@/components/common/ui';
import { Confidence, DemoBadge, ModuleBadge, SeverityBadge, StatusBadge } from '@/components/common/Badges';
import { InfoTip } from '@/components/common/Tip';
import { AnalysisThumb, AnalysisTimeline, FindingThumb, FootagePlayer, RatingBadge, activeAt, usePlayback } from './shared';
import { cn } from '@/utils/cn';

export function AnalysisReportPage() {
  const { analysisId } = useParams();
  const a = useAnalysisStore((s) => s.analyses.find((x) => x.id === analysisId));
  if (!a)
    return (
      <Card className="mx-auto mt-6 max-w-lg">
        <EmptyState
          icon={FileVideo}
          title="Analysis not found"
          body="Uploaded footage and its analyses live only in this browser session, so they are cleared when the page is reloaded."
          action={
            <Link className="btn-primary" to="/analysis">
              Go to Footage Analysis
            </Link>
          }
        />
      </Card>
    );
  return a.status === 'complete' ? <Report key={a.id} a={a} /> : <Processing a={a} />;
}

function subtitleFor(a: FootageAnalysis) {
  return [a.id, a.task || null, `analyzed ${fmtDate(a.createdAt, { year: true })} ${fmtTime(a.createdAt)}`, `${a.source.durationEstimated ? '~' : ''}${fmtDuration(a.source.durationSec)}`].filter(Boolean).join(' · ');
}

// ─── Processing ────────────────────────────────────────────────────────────────

function Processing({ a }: { a: FootageAnalysis }) {
  const navigate = useNavigate();
  const remove = useAnalysisStore((s) => s.remove);
  const stages = stagePlan(a);
  const prog = stageProgress(stages, a.elapsedMs);
  const D = a.source.durationSec;
  const pct = Math.min(1, a.elapsedMs / a.totalMs);
  const found = a.report.findings.filter((f) => f.startSec <= prog.scanned * D);
  const crit = found.filter((f) => f.severity === 'critical').length;
  const eta = Math.max(0, Math.ceil((a.totalMs - a.elapsedMs) / 1000));

  return (
    <div>
      <PageHeader
        title={a.title}
        meta={
          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Analyzing
          </span>
        }
        subtitle={subtitleFor(a)}
        actions={
          <button
            className="btn-secondary"
            onClick={() => {
              remove(a.id);
              navigate('/analysis');
            }}
          >
            <X className="h-4 w-4" /> Cancel analysis
          </button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-7">
          <div className="relative overflow-hidden rounded-lg">
            <AnalysisThumb analysis={a} className="w-full rounded-lg" />
            <div className="absolute inset-0 bg-slate-950/35" />
            <div className="scanline absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-transparent via-indigo-300/30 to-transparent" />
            <div className="absolute top-2 left-2 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">{a.source.fileName}</div>
            <div className="absolute inset-x-0 bottom-0 px-3 pb-2.5">
              <div className="mb-1 flex justify-between font-mono text-[11px] text-white/90 tabular-nums">
                <span>Scanned {fmtClock(prog.scanned * D)}</span>
                <span>{fmtClock(D)}</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-white/25">
                <div className="h-full bg-indigo-400" style={{ width: `${prog.scanned * 100}%` }} />
              </div>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-slate-800">{stages[prog.index].label}…</span>
              <span className="text-sm text-slate-500 tabular-nums">
                {Math.round(pct * 100)}% · about {eta} s left
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Analysis progress">
              <div className="h-full rounded-full bg-indigo-500 transition-[width] duration-150" style={{ width: `${pct * 100}%` }} />
            </div>
            <p className="mt-2 text-xs text-slate-500">You can leave this page. You'll get a notification when the report is ready.</p>
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader title="Pipeline" subtitle="Simulated processing steps" />
          <ol className="space-y-3 px-4 pb-4">
            {stages.map((s, i) => {
              const done = i < prog.index || pct >= 1;
              const running = i === prog.index && pct < 1;
              return (
                <li key={s.key} className="flex gap-3">
                  {done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : running ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-indigo-600" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />}
                  <span className="min-w-0">
                    <span className={cn('block text-sm', done ? 'text-slate-700' : running ? 'font-medium text-slate-900' : 'text-slate-400')}>{s.label}</span>
                    <span className={cn('block text-xs', running || done ? 'text-slate-500' : 'text-slate-400')}>{s.detail}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </Card>

        <Card className="lg:col-span-12">
          <CardHeader
            title="Detections so far"
            subtitle={found.length ? `${found.length} found · ${crit} critical` : 'Risk situations appear here as the footage is scanned'}
          />
          <div className="px-4 pb-4">
            {found.length === 0 ? (
              <p className="py-3 text-sm text-slate-400">{prog.scanned > 0 ? 'Nothing found yet…' : 'Waiting for detection to start…'}</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {found
                  .slice(-6)
                  .reverse()
                  .map((f) => (
                    <li key={f.id} className="fade-in flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2">
                      <SeverityBadge severity={f.severity} size="xs" />
                      <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{categoryName(f.category_id)}</span>
                      <span className="font-mono text-xs text-slate-500">{fmtClock(f.startSec)}</span>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─── Report ────────────────────────────────────────────────────────────────────

function Report({ a }: { a: FootageAnalysis }) {
  const r = a.report;
  const pb = usePlayback(a.source.durationSec, !!a.source.objectUrl && a.source.previewable);
  const playerRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const long = a.source.durationSec >= 3600;
  const activeIds = new Set(activeAt(r.findings, pb.time).map((f) => f.id));
  const crit = r.findings.filter((f) => f.severity === 'critical').length;
  const warn = r.findings.length - crit;

  const select = (f: AnalysisFinding) => {
    setSelected(f.id);
    pb.seek(f.startSec + 0.05);
    playerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const exportCsv = () => {
    const recFor = new Map(r.recommendations.flatMap((x) => x.findingIds.map((id) => [id, x.title] as const)));
    downloadCsv(
      `${a.id}_findings.csv`,
      r.findings.map((f) => ({
        analysis_id: a.id,
        finding_id: f.id,
        file: a.source.fileName,
        start: fmtClock(f.startSec, long),
        end: fmtClock(f.endSec, long),
        duration_s: Math.round(f.endSec - f.startSec),
        module: moduleName(f.module_id),
        category: categoryName(f.category_id),
        severity: f.severity,
        confidence: f.confidence,
        subject: f.subject,
        description: f.description,
        measurements: f.measurements.map((m) => `${m.label}: ${m.value}${m.unit ? ` ${m.unit}` : ''}`).join('; '),
        recommendation: recFor.get(f.id) ?? '',
        simulated: 'yes',
      })),
    );
  };

  const ppe = r.safety?.ppeCompliance;

  return (
    <div>
      <PageHeader
        title={a.title}
        meta={
          <>
            <RatingBadge rating={r.rating} />
            <DemoBadge />
          </>
        }
        subtitle={subtitleFor(a)}
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <button className="btn-secondary" onClick={exportCsv} disabled={!r.findings.length}>
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </button>
            <button className="btn-secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print / PDF
            </button>
            <Link className="btn-ghost" to="/analysis">
              <Plus className="h-4 w-4" /> New analysis
            </Link>
          </div>
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/60 px-3 py-2 text-xs text-indigo-900">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          <b>Simulated assessment.</b> No AI model analyzed this footage. Findings, scores and timestamps are generated demo data for trying out the workflow, so don't use them for real safety decisions.
        </span>
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="self-start xl:col-span-8">
          <CardHeader
            title="Footage review"
            subtitle="Play the footage, or click a marker or a finding to jump to that moment."
            actions={
              <div className="flex items-center gap-3 text-xs text-slate-600">
                {(['critical', 'warning'] as Severity[]).map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: RISK_META[s].hex }} /> {RISK_META[s].label}
                  </span>
                ))}
              </div>
            }
          />
          <div className="space-y-4 px-4 pb-4">
            <div ref={playerRef} className="scroll-mt-20">
              <FootagePlayer analysis={a} pb={pb} findings={r.findings} />
            </div>
            <AnalysisTimeline analysis={a} report={r} pb={pb} onSelect={select} />
          </div>
        </Card>

        <div className="min-w-0 space-y-4 xl:col-span-4">
          <ScoreCard a={a} />
          <div className="grid grid-cols-2 gap-3">
            <MetricCard label="Findings" value={r.findings.length} sub={`${crit} critical · ${warn} warning`} tone={crit ? 'critical' : warn ? 'warning' : 'normal'} />
            <MetricCard label="Time at risk" value={`${Math.round(r.timeAtRiskPct)}%`} sub="of footage with a finding" info="Share of the recording during which at least one risk situation is active." />
            <MetricCard label="People tracked" value={r.people} sub={r.vehicles ? `${r.vehicles} vehicle${r.vehicles > 1 ? 's' : ''} tracked` : 'No vehicles tracked'} />
            {ppe !== undefined ? (
              <MetricCard label="PPE compliance" value={`${ppe}%`} sub="of observed worker time" tone={ppe >= 95 ? 'normal' : ppe >= 85 ? 'warning' : 'critical'} />
            ) : (
              <MetricCard label="Peak REBA" value={r.ergonomics!.reba} sub={`${rebaLevel(r.ergonomics!.reba).label} risk`} tone={rebaLevel(r.ergonomics!.reba).state} />
            )}
          </div>
          <DetailsCard a={a} />
        </div>

        <div className="min-w-0 xl:col-span-7">
          <FindingsCard a={a} activeIds={activeIds} selected={selected} onSelect={select} />
        </div>
        <div className="min-w-0 xl:col-span-5">
          <RecommendationsCard a={a} onSelect={select} />
        </div>

        {(r.safety || r.ergonomics) && (
          <div className={cn('grid gap-4 xl:col-span-12', r.safety && r.ergonomics && 'lg:grid-cols-2')}>
            {r.safety && <SafetyCard a={a} onSelect={select} />}
            {r.ergonomics && <ErgonomicsCard a={a} />}
          </div>
        )}
      </div>
    </div>
  );
}

function ScoreCard({ a }: { a: FootageAnalysis }) {
  const r = a.report;
  return (
    <Card className="p-4">
      <div className="flex items-center gap-1.5 text-[13px] text-slate-500">
        Overall risk score
        <InfoTip content="Combines how often risk situations occur (per 5 minutes of footage) and how severe they are, the share of footage with risk present, and peak ergonomic load. Any critical finding rates the footage at least High. 0 means no risk observed; 100 means severe, sustained risk." />
      </div>
      <div className="mt-1 flex items-end gap-2">
        <span className="text-5xl leading-none font-semibold tracking-tight text-slate-900">{r.score}</span>
        <span className="mb-0.5 text-sm text-slate-400">/ 100</span>
        <span className="mb-0.5 ml-auto">
          <RatingBadge rating={r.rating} />
        </span>
      </div>
      <div className="relative mt-4">
        <div className="flex h-2 gap-0.5">
          {RATING_BANDS.map((b) => (
            <div key={b.rating} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flex: `${b.to - b.from} 1 0`, background: RATING_META[b.rating].hex, opacity: b.rating === r.rating ? 1 : 0.25 }} />
          ))}
        </div>
        <div className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded-full bg-slate-900 ring-2 ring-white" style={{ left: `${r.score}%` }} aria-hidden />
        <div className="mt-1.5 flex gap-0.5 text-[10px] text-slate-400">
          {RATING_BANDS.map((b) => (
            <span key={b.rating} className={cn('truncate', b.rating === r.rating && 'font-semibold text-slate-700')} style={{ flex: `${b.to - b.from} 1 0` }}>
              {RATING_META[b.rating].label.replace(' risk', '')}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-slate-700">{r.summary}</p>
    </Card>
  );
}

function DetailsCard({ a }: { a: FootageAnalysis }) {
  const navigate = useNavigate();
  const remove = useAnalysisStore((s) => s.remove);
  const { source } = a;
  return (
    <Card>
      <CardHeader title="Footage details" />
      <dl className="px-4 pb-2">
        <KV k="File" v={<span className="block max-w-[200px] truncate" title={source.fileName}>{source.fileName}</span>} />
        <KV k="Duration" v={`${source.durationEstimated ? '~' : ''}${fmtDuration(source.durationSec)}`} />
        <KV k="Resolution · size" v={`${source.width && source.height ? `${source.width}×${source.height}` : 'Unknown'} · ${fmtBytes(source.sizeBytes)}`} />
        {a.task && <KV k="Task" v={a.task} />}
        <KV k="Modules" v={<span className="inline-flex gap-1">{a.modules.map((m) => <ModuleBadge key={m} moduleId={m} size="xs" />)}</span>} />
        <KV k="Sensitivity" v={`${SENSITIVITY[a.sensitivity].label} (≥ ${Math.round(SENSITIVITY[a.sensitivity].minConfidence * 100)}%)`} />
        <KV k="Analyzed" v={`${fmtDateTime(a.completedAt ?? a.createdAt)} · ${a.createdBy}`} />
      </dl>
      <div className="no-print border-t border-slate-100 px-4 py-2">
        <button
          className="btn-ghost -ml-2 px-2 text-xs text-red-600 hover:bg-red-50"
          onClick={() => {
            if (window.confirm(`Delete analysis ${a.id}? This can't be undone.`)) {
              remove(a.id);
              navigate('/analysis');
            }
          }}
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete analysis
        </button>
      </div>
    </Card>
  );
}

// ─── Findings ──────────────────────────────────────────────────────────────────

function FindingsCard({ a, activeIds, selected, onSelect }: { a: FootageAnalysis; activeIds: Set<string>; selected: string | null; onSelect: (f: AnalysisFinding) => void }) {
  const r = a.report;
  const [mod, setMod] = useState<'all' | ModuleId>('all');
  const [sev, setSev] = useState<'all' | Severity>('all');
  const [open, setOpen] = useState<string | null>(null);
  const recFor = useMemo(() => new Map(r.recommendations.flatMap((x) => x.findingIds.map((id) => [id, x] as const))), [r.recommendations]);
  const list = r.findings.filter((f) => (mod === 'all' || f.module_id === mod) && (sev === 'all' || f.severity === sev));

  return (
    <Card>
      <CardHeader
        title="Findings"
        subtitle={`${r.findings.length} risk situation${r.findings.length === 1 ? '' : 's'}, in order of appearance`}
        actions={
          r.findings.length > 0 && (
            <>
              {a.modules.length > 1 && (
                <Segmented<'all' | ModuleId> size="sm" value={mod} onChange={setMod} options={[{ value: 'all', label: 'All' }, ...a.modules.map((m) => ({ value: m, label: moduleName(m) }))]} />
              )}
              <Segmented<'all' | Severity>
                size="sm"
                value={sev}
                onChange={setSev}
                options={[
                  { value: 'all', label: 'Any severity' },
                  { value: 'critical', label: 'Critical' },
                  { value: 'warning', label: 'Warning' },
                ]}
              />
            </>
          )
        }
      />
      {list.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title={r.findings.length ? 'No findings match these filters' : 'No risk situations detected'}
          body={r.findings.length ? undefined : `Nothing was detected above the ${SENSITIVITY[a.sensitivity].label.toLowerCase()} confidence threshold. Try the Sensitive setting to surface possible near misses.`}
        />
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {list.map((f) => {
            const isActive = activeIds.has(f.id);
            const expanded = open === f.id;
            const cat = CATEGORY_BY_ID.get(f.category_id)!;
            const rec = recFor.get(f.id);
            return (
              <li key={f.id} className={cn('px-4 py-3 transition-colors', isActive ? 'bg-indigo-50/60' : selected === f.id && 'bg-slate-50')}>
                <div className="flex gap-3">
                  <button onClick={() => onSelect(f)} className="group relative w-24 shrink-0 self-start overflow-hidden rounded-md sm:w-28" aria-label={`Play ${f.id} from ${fmtClock(f.startSec)}`}>
                    <FindingThumb analysis={a} finding={f} className="w-full" />
                    <span className="absolute inset-0 flex items-center justify-center transition group-hover:bg-black/35">
                      <Play className="h-5 w-5 text-white opacity-0 transition group-hover:opacity-100" />
                    </span>
                    <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 font-mono text-[10px] text-white">{fmtClock(f.startSec)}</span>
                    <span className="absolute inset-y-0 left-0 w-1" style={{ background: RISK_META[f.severity].hex }} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs text-slate-400">{f.id}</span>
                      <span className="text-sm font-semibold text-slate-900">{cat.name}</span>
                      <SeverityBadge severity={f.severity} size="xs" />
                      <ModuleBadge moduleId={f.module_id} size="xs" />
                      {isActive && <span className="rounded bg-indigo-600 px-1.5 text-[10px] font-semibold tracking-wide text-white uppercase">On screen</span>}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono">
                        {fmtClock(f.startSec)}–{fmtClock(f.endSec)}
                      </span>{' '}
                      · {fmtDuration(f.endSec - f.startSec)} · {f.subject}
                    </div>
                    <p className="mt-1 text-sm text-slate-700">{f.description}</p>
                    <div className="mt-1.5 flex items-center justify-between gap-3 sm:hidden">
                      <Confidence value={f.confidence} />
                      <button className="btn-ghost no-print px-2 py-1 text-xs" onClick={() => setOpen(expanded ? null : f.id)} aria-expanded={expanded}>
                        {expanded ? 'Less' : 'Details'} <ChevronDown className={cn('h-3.5 w-3.5 transition', expanded && 'rotate-180')} />
                      </button>
                    </div>
                    {expanded && (
                      <div className="fade-in mt-2 space-y-2">
                        {f.measurements.length > 0 && (
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {f.measurements.map((m) => (
                              <div key={m.label} className="rounded-lg border border-slate-100 p-2">
                                <div className="text-[11px] text-slate-500">{m.label}</div>
                                <div className="text-sm font-semibold text-slate-800 tabular-nums">
                                  {m.value} <span className="text-xs font-normal text-slate-500">{m.unit}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="text-xs text-slate-500">
                          <span className="font-medium text-slate-600">Rule triggered:</span> {f.severity === 'critical' ? cat.severity_configuration.criticalRule : cat.severity_configuration.warningRule}
                        </p>
                        {rec && (
                          <div className="rounded-lg bg-amber-50/70 px-2.5 py-2 text-xs text-slate-700">
                            <span className="font-medium text-slate-800">Recommended action: {rec.title}.</span> {rec.detail}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="hidden shrink-0 flex-col items-end gap-2 sm:flex">
                    <Confidence value={f.confidence} />
                    <button className="btn-ghost no-print px-2 py-1 text-xs" onClick={() => setOpen(expanded ? null : f.id)} aria-expanded={expanded}>
                      {expanded ? 'Less' : 'Details'} <ChevronDown className={cn('h-3.5 w-3.5 transition', expanded && 'rotate-180')} />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function RecommendationsCard({ a, onSelect }: { a: FootageAnalysis; onSelect: (f: AnalysisFinding) => void }) {
  const r = a.report;
  const byId = new Map(r.findings.map((f) => [f.id, f]));
  return (
    <Card>
      <CardHeader
        title="Recommended corrective actions"
        subtitle="Ordered by priority"
        info="Prefer controls higher in the hierarchy: elimination and engineering controls are more effective than administrative controls, which are more effective than PPE."
      />
      <ol className="divide-y divide-slate-100 border-t border-slate-100">
        {r.recommendations.map((x, i) => (
          <li key={x.id} className="flex gap-3 px-4 py-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900">{x.title}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                <span className={cn('rounded-md px-1.5 text-[11px] font-medium ring-1 ring-inset', PRIORITY_META[x.priority].cls)}>
                  {PRIORITY_META[x.priority].label} · {PRIORITY_META[x.priority].when}
                </span>
                <span className="rounded-md bg-white px-1.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200 ring-inset">{x.control === 'PPE' ? 'PPE' : `${x.control} control`}</span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600">{x.detail}</p>
              {x.findingIds.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {x.findingIds.map((id) => {
                    const f = byId.get(id)!;
                    return (
                      <button key={id} onClick={() => onSelect(f)} className="rounded border border-slate-200 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
                        {id} · {fmtClock(f.startSec)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

// ─── Module assessments ────────────────────────────────────────────────────────

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
      <div className="text-[11px] leading-tight text-slate-500">{label}</div>
      <div className="text-lg font-semibold text-slate-900">{value}</div>
      {sub && <div className="text-[11px] leading-tight text-slate-500">{sub}</div>}
    </div>
  );
}

function SafetyCard({ a, onSelect }: { a: FootageAnalysis; onSelect: (f: AnalysisFinding) => void }) {
  const s = a.report.safety!;
  const applicable = s.checks.filter((c) => c.status !== 'na').length;
  const failed = s.checks.filter((c) => c.status === 'fail').length;
  const safetyFindings = a.report.findings.filter((f) => f.module_id === 'safety');
  const meta = {
    fail: { icon: CircleX, cls: 'text-red-600', label: 'Violations' },
    pass: { icon: CheckCircle2, cls: 'text-emerald-600', label: 'Pass' },
    na: { icon: CircleMinus, cls: 'text-slate-400', label: 'N/A' },
  } as const;
  return (
    <Card>
      <CardHeader
        title={
          <>
            <HardHat className="h-4 w-4 text-blue-600" /> Safety assessment
          </>
        }
        subtitle="Safety rules evaluated across the whole recording"
      />
      <div className="grid grid-cols-3 gap-2 px-4">
        <Stat label="PPE compliance" value={`${s.ppeCompliance}%`} sub="of observed worker time" />
        <Stat label="Safety findings" value={safetyFindings.length} sub={`${safetyFindings.filter((f) => f.severity === 'critical').length} critical`} />
        <Stat label="Rules failed" value={`${failed} / ${applicable}`} sub={`${s.checks.length - applicable} not applicable`} />
      </div>
      <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
        {s.checks.map((c) => {
          const cat = CATEGORY_BY_ID.get(c.category_id)!;
          const m = meta[c.status];
          const first = c.firstAt !== null ? safetyFindings.find((f) => f.category_id === c.category_id) : undefined;
          return (
            <li key={c.category_id} className="flex flex-wrap items-start gap-x-3 gap-y-0.5 px-4 py-2.5 sm:flex-nowrap">
              <m.icon className={cn('mt-0.5 h-4 w-4 shrink-0', m.cls)} aria-label={m.label} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-slate-800">{cat.name}</div>
                <div className="text-xs text-slate-500">
                  Warning: {cat.severity_configuration.warningRule}. Critical: {cat.severity_configuration.criticalRule}.
                </div>
              </div>
              <div className="w-full pl-7 sm:w-auto sm:shrink-0 sm:pl-0 sm:text-right">
                <div className={cn('text-xs font-semibold', m.cls)}>{m.label}</div>
                {first ? (
                  <button className="text-[11px] text-indigo-600 hover:underline" onClick={() => onSelect(first)}>
                    {c.note}
                  </button>
                ) : (
                  <div className="text-[11px] text-slate-500 sm:max-w-[180px]">{c.note}</div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function ErgonomicsCard({ a }: { a: FootageAnalysis }) {
  const e = a.report.ergonomics!;
  const reba = rebaLevel(e.reba);
  const rula = rulaLevel(e.rula);
  const worst = [...e.regions].sort((x, y) => y.score - x.score)[0];
  const bands = [
    { key: 'neutral', label: 'Neutral', pct: e.posture.neutral, hex: RISK_META.normal.hex },
    { key: 'moderate', label: 'Moderate risk', pct: e.posture.moderate, hex: RISK_META.warning.hex },
    { key: 'high', label: 'High risk', pct: e.posture.high, hex: RISK_META.critical.hex },
  ];
  return (
    <Card>
      <CardHeader
        title={
          <>
            <PersonStanding className="h-4 w-4 text-teal-600" /> Ergonomic assessment
          </>
        }
        subtitle="Posture and load estimated from body keypoints"
        info="REBA (Rapid Entire Body Assessment) scores whole-body posture from 1 to 15. RULA (Rapid Upper Limb Assessment) scores arms, neck and trunk from 1 to 7. Higher means more risk."
      />
      <div className="grid grid-cols-2 gap-2 px-4 sm:grid-cols-4">
        <Stat label="Peak REBA" value={e.reba} sub={`${reba.label} risk`} />
        <Stat label="Peak RULA" value={e.rula} sub={rula.label} />
        <Stat label="Lifts observed" value={e.lifts} sub="manual lifts" />
        <Stat label="Repetition" value={e.repetitionRate} sub="reps/min, peak" />
      </div>

      <div className="px-4 pt-4">
        <div className="label-xs mb-2">Load by body region</div>
        <div className="space-y-2">
          {e.regions.map((g) => (
            <div key={g.region} className="grid grid-cols-[96px_1fr_auto] items-center gap-3 sm:grid-cols-[110px_1fr_auto]">
              <span className="truncate text-sm text-slate-700" title={g.driver ? `Mainly from ${g.driver.toLowerCase()}` : undefined}>
                {g.region}
              </span>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full" style={{ width: `${g.score}%`, background: RISK_META[g.level].hex }} />
              </div>
              <span className="flex w-[104px] items-center justify-end gap-1.5">
                <span className="font-mono text-xs text-slate-700 tabular-nums">{g.score}</span>
                <StatusBadge state={g.level} size="xs" label={REGION_LEVEL_LABEL[g.level]} />
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Highest load: <span className="font-medium text-slate-700">{worst.region.toLowerCase()}</span>
          {worst.driver ? `, mainly from ${worst.driver.toLowerCase()}.` : '. No ergonomic findings contributed.'}
        </p>
      </div>

      <div className="px-4 py-4">
        <div className="label-xs mb-2">Share of footage in each posture band</div>
        <div className="flex h-3 gap-0.5">
          {bands
            .filter((b) => b.pct > 0)
            .map((b) => (
              <div key={b.key} title={`${b.label}: ${b.pct}%`} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flex: `${b.pct} 1 0`, background: b.hex }} />
            ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          {bands.map((b) => (
            <span key={b.key} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: b.hex }} /> {b.label}
              <span className="font-medium text-slate-800 tabular-nums">{b.pct}%</span>
            </span>
          ))}
        </div>
      </div>
    </Card>
  );
}
