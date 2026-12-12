import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, FileVideo, Upload } from 'lucide-react';
import { useAnalysisStore } from '@/stores/analysisStore';
import { categoryName } from '@/data/modules';
import { PRIORITY_META, RATING_META, ratingFor } from '@/utils/footageAnalysis';
import { fmtDuration } from '@/utils/time';
import { RISK_META } from '@/utils/risk';
import { Card, CardHeader, EmptyState, MetricCard, PageHeader } from '@/components/common/ui';
import { AnalysisRow } from '@/features/analysis/FootageAnalysisPage';
import { cn } from '@/utils/cn';

/** Overview for the footage-only plan: built from footage analyses, with no live camera data. */
export function FootageOverview() {
  const analyses = useAnalysisStore((s) => s.analyses);
  const navigate = useNavigate();
  const done = useMemo(() => analyses.filter((a) => a.status === 'complete'), [analyses]);
  const processing = analyses.length - done.length;

  const stats = useMemo(() => {
    const findings = done.flatMap((a) => a.report.findings);
    const footageSec = done.reduce((n, a) => n + a.source.durationSec, 0);
    const avg = done.length ? Math.round(done.reduce((n, a) => n + a.report.score, 0) / done.length) : 0;
    const byCat = new Map<string, { warning: number; critical: number }>();
    for (const f of findings) {
      const c = byCat.get(f.category_id) ?? { warning: 0, critical: 0 };
      c[f.severity === 'critical' ? 'critical' : 'warning']++;
      byCat.set(f.category_id, c);
    }
    const categories = [...byCat.entries()]
      .map(([id, c]) => ({ id, ...c, total: c.warning + c.critical }))
      .sort((a, b) => b.critical - a.critical || b.total - a.total)
      .slice(0, 6);
    const actions = done
      .flatMap((a) => a.report.recommendations.map((r) => ({ ...r, analysis: a })))
      .sort((a, b) => PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank || b.analysis.createdAt - a.analysis.createdAt)
      .slice(0, 5);
    return {
      findings: findings.length,
      critical: findings.filter((f) => f.severity === 'critical').length,
      footageSec,
      avg,
      categories,
      actions,
      immediate: done.reduce((n, a) => n + a.report.recommendations.filter((r) => r.priority === 'immediate').length, 0),
    };
  }, [done]);
  const maxCat = Math.max(1, ...stats.categories.map((c) => c.total));

  return (
    <div>
      <PageHeader
        title="Overview"
        subtitle="Footage analysis workspace"
        actions={
          <button className="btn-primary" onClick={() => navigate('/analysis')}>
            <Upload className="h-4 w-4" /> Analyze footage
          </button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Analyses" value={done.length} sub={processing ? `${processing} in progress` : 'All complete'} tone="primary" onClick={() => navigate('/analysis')} />
        <MetricCard label="Footage reviewed" value={fmtDuration(stats.footageSec)} sub="Across all reports" tone="neutral" />
        <MetricCard label="Findings" value={stats.findings} sub={`${stats.critical} critical`} tone="critical" />
        <MetricCard
          label="Average risk score"
          value={stats.avg}
          sub={done.length ? RATING_META[ratingFor(stats.avg)].label : '—'}
          tone={done.length ? (RATING_META[ratingFor(stats.avg)].state === 'normal' ? 'normal' : RATING_META[ratingFor(stats.avg)].state === 'warning' ? 'warning' : 'critical') : 'neutral'}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader
            title="Recent analyses"
            actions={
              <Link to="/analysis" className="btn-ghost px-2 py-1 text-xs">
                All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="space-y-2 px-3 pb-3">
            {analyses.length === 0 && <EmptyState icon={FileVideo} title="No analyses yet" body="Upload a video to create your first assessment." />}
            {analyses.slice(0, 4).map((a) => (
              <AnalysisRow key={a.id} a={a} />
            ))}
          </div>
        </Card>

        <div className="space-y-4 xl:col-span-5">
          <Card>
            <CardHeader title="Top findings" subtitle="By category, across all analyses" />
            <div className="space-y-2.5 px-4 pb-4">
              {stats.categories.length === 0 && <p className="py-4 text-center text-sm text-slate-500">No findings yet.</p>}
              {stats.categories.map((c) => (
                <div key={c.id}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate text-slate-700">{categoryName(c.id)}</span>
                    <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                      {c.total}
                      {c.critical > 0 && <span className="text-red-700"> · {c.critical} critical</span>}
                    </span>
                  </div>
                  <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div style={{ width: `${(c.critical / maxCat) * 100}%`, background: RISK_META.critical.hex }} />
                    <div style={{ width: `${(c.warning / maxCat) * 100}%`, background: RISK_META.warning.hex }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Corrective actions" subtitle={`${stats.immediate} need action within 24 h`} />
            <div className="divide-y divide-slate-100 px-1.5 pb-1.5">
              {stats.actions.map((r) => {
                return (
                  <Link key={`${r.analysis.id}-${r.id}`} to={`/analysis/${r.analysis.id}`} className="flex items-start gap-3 rounded-lg px-2.5 py-2.5 hover:bg-slate-50">
                    <span className={cn('mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1', PRIORITY_META[r.priority].cls)}>{PRIORITY_META[r.priority].label}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-800">{r.title}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {r.analysis.id} · {r.analysis.title}
                      </span>
                    </span>
                  </Link>
                );
              })}
              {stats.actions.length === 0 && <p className="py-4 text-center text-sm text-slate-500">No corrective actions yet.</p>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
