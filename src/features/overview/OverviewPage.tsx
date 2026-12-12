import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from 'recharts';
import { ArrowRight } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { useEvents, useNow, useZoneStatuses } from '@/hooks/useData';
import { CAMERAS, FACILITIES, ZONES } from '@/data/facilities';
import { DEFAULT_REPORT_MONTH, DEMO_NOW, DEMO_TODAY } from '@/data/clock';
import { buildMonthReport, cameraStatusOf, eventsInRange, sortAlerts } from '@/utils/analytics';
import { HOUR, fmtDateLong, parseDateKey } from '@/utils/time';
import { RISK_META } from '@/utils/risk';
import type { RiskState } from '@/types';
import { Card, CardHeader, MetricCard, PageHeader } from '@/components/common/ui';
import { StatusBadge } from '@/components/common/Badges';
import { EventCard } from '@/components/events/EventCard';
import { usePlan } from '@/stores/authStore';
import { hasRealtime } from '@/auth/access';
import { FootageOverview } from './FootageOverview';

export function OverviewPage() {
  return hasRealtime(usePlan()) ? <RealtimeOverview /> : <FootageOverview />;
}

function RealtimeOverview() {
  const events = useEvents();
  const outages = useAppStore((s) => s.outages);
  const overrides = useAppStore((s) => s.cameraStatus);
  const setFacility = useAppStore((s) => s.setFacility);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const navigate = useNavigate();
  const now = useNow();
  const statuses = useZoneStatuses('all');
  const mid = parseDateKey(DEMO_TODAY);
  const today = useMemo(() => eventsInRange(events, mid, mid + 24 * HOUR), [events, mid]);
  const monthIdx = useMemo(
    () => new Map(FACILITIES.map((f) => [f.id, buildMonthReport({ facilityIds: [f.id], month: DEFAULT_REPORT_MONTH, module: 'all', events, outages, now: DEMO_NOW })])),
    // Historical month: no need to recompute on live ticks
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [outages],
  );

  const activeCritical = today.filter((e) => e.end_timestamp === null && e.severity === 'critical').length;
  const unreviewed = today.filter((e) => e.status === 'new').length;
  const online = CAMERAS.filter((c) => cameraStatusOf(c, overrides) !== 'offline').length;
  const hourly = Array.from({ length: 14 }, (_, i) => {
    const h = i + 6;
    const evs = today.filter((e) => new Date(e.start_timestamp).getHours() === h);
    return { hour: `${String(h).padStart(2, '0')}:00`, Warning: evs.filter((e) => e.severity === 'warning').length, Critical: evs.filter((e) => e.severity === 'critical').length };
  });
  const priority = sortAlerts(today.filter((e) => e.status === 'new' || e.end_timestamp === null)).slice(0, 5);
  const nowHour = `${String(new Date(now).getHours()).padStart(2, '0')}:00`;

  return (
    <div>
      <PageHeader title="Overview" subtitle={fmtDateLong(DEMO_TODAY)} />
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Active critical" value={activeCritical} tone="critical" onClick={() => navigate('/monitoring')} />
        <MetricCard label="Events today" value={today.length} sub={`${today.filter((e) => e.severity === 'critical').length} critical`} tone="warning" onClick={() => navigate(`/events?from=${DEMO_TODAY}&to=${DEMO_TODAY}`)} />
        <MetricCard label="Awaiting review" value={unreviewed} tone="primary" onClick={() => navigate(`/events?from=${DEMO_TODAY}&to=${DEMO_TODAY}&status=new`)} />
        <MetricCard label="Cameras online" value={`${online}/${CAMERAS.length}`} tone="unavailable" onClick={() => navigate('/cameras')} />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        {FACILITIES.map((f) => {
          const zones = ZONES.filter((z) => z.facility_id === f.id);
          const c = { normal: 0, warning: 0, critical: 0, unavailable: 0 } as Record<RiskState, number>;
          zones.forEach((z) => c[statuses.get(z.id)!.state]++);
          const ft = today.filter((e) => e.facility_id === f.id);
          const worstState: RiskState = c.critical ? 'critical' : c.warning ? 'warning' : 'normal';
          return (
            <button
              key={f.id}
              onClick={() => {
                setFacility(f.id);
                navigate('/monitoring');
              }}
              className="card p-4 text-left transition hover:border-slate-300"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="truncate font-semibold text-slate-900">{f.name}</h3>
                <StatusBadge state={worstState} size="xs" />
              </div>
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-slate-100">
                {(['critical', 'warning', 'normal', 'unavailable'] as RiskState[]).map((s) => (
                  <div key={s} className={RISK_META[s].dot} style={{ width: `${(c[s] / zones.length) * 100}%` }} title={`${c[s]} ${RISK_META[s].label}`} />
                ))}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <Stat value={ft.length} label="Events" />
                <Stat value={ft.filter((e) => e.severity === 'critical').length} label="Critical" critical />
                <Stat value={monthIdx.get(f.id)!.pi.score.toFixed(0)} label="Index" />
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader title="Events today" />
          <div className="h-60 px-3 pb-3">
            <ResponsiveContainer>
              <BarChart data={hourly} margin={{ top: 18, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} cursor={{ fill: '#f8fafc' }} />
                <ReferenceLine x={nowHour} stroke="#4f46e5" strokeDasharray="3 3" />
                <Bar dataKey="Warning" stackId="a" fill={RISK_META.warning.hex} />
                <Bar dataKey="Critical" stackId="a" fill={RISK_META.critical.hex} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="xl:col-span-5">
          <CardHeader
            title="Needs attention"
            actions={
              <button className="btn-ghost px-2 py-1 text-xs" onClick={() => navigate(`/events?from=${DEMO_TODAY}&to=${DEMO_TODAY}&status=new`)}>
                All <ArrowRight className="h-3.5 w-3.5" />
              </button>
            }
          />
          <div className="px-1.5 pb-2">
            {priority.map((e) => (
              <EventCard key={e.id} event={e} showFacility onClick={() => openDrawer({ type: 'event', id: e.id })} />
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Stat({ value, label, critical }: { value: number | string; label: string; critical?: boolean }) {
  return (
    <div>
      <div className={critical && Number(value) > 0 ? 'text-xl font-semibold text-red-700 tabular-nums' : 'text-xl font-semibold text-slate-900 tabular-nums'}>{value}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  );
}
