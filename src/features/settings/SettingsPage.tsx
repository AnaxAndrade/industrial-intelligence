import { Play, Pause, SkipForward, RotateCcw, Sparkles, Building, Info } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { MODULES, CATEGORIES } from '@/data/modules';
import { ORGANIZATION, ZONES } from '@/data/facilities';
import { DATA_START, DEMO_TODAY } from '@/data/clock';
import { fmtDateLong, fmtTimeSec } from '@/utils/time';
import { Card, CardHeader, KV, PageHeader, Segmented } from '@/components/common/ui';
import { DemoBadge, moduleIcon } from '@/components/common/Badges';
import { cn } from '@/utils/cn';
import { usePlan } from '@/stores/authStore';
import { hasRealtime } from '@/auth/access';

export function SettingsPage() {
  const s = useAppStore();
  const live = hasRealtime(usePlan());
  return (
    <div>
      <PageHeader title="Settings" />
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <Card>
            <CardHeader title="Intelligence modules" />
            <div className="divide-y divide-slate-100">
              {MODULES.map((m) => {
                const Icon = moduleIcon(m.id);
                const cats = CATEGORIES.filter((c) => c.module_id === m.id);
                const zones = ZONES.filter((z) => z.active_modules.includes(m.id));
                return (
                  <div key={m.id} className="flex flex-wrap items-start gap-3 p-4">
                    <span className={cn('rounded-lg p-2', m.status === 'active' ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-400')}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{m.name}</span>
                        {m.status === 'active' ? (
                          <span className="rounded bg-emerald-50 px-1.5 text-[10px] font-semibold text-emerald-700 uppercase">Active</span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 text-[10px] font-semibold text-slate-500 uppercase"><Sparkles className="h-2.5 w-2.5" /> Coming soon</span>
                        )}
                      </div>
                      <p className="text-sm text-slate-500">{m.description}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                        {m.dataShape.map((d) => <span key={d} className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{d.replace('_', ' ')}</span>)}
                        {m.supported_metrics.map((x) => <span key={x.id} className="rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-700">{x.name} ({x.unit}){x.classification === 'none' ? ' · no G/Y/R' : ''}</span>)}
                      </div>
                      {m.status === 'active' && (
                        <p className="mt-2 text-xs text-slate-500">
                          {cats.length} detection categories · enabled in {zones.length} zones
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          {live && <Card>
            <CardHeader title="Notifications" />
            <div className="divide-y divide-slate-100">
              {([
                ['critical', 'Critical events', 'Immediate notification for any new critical event'],
                ['warning', 'Warning events', 'Notify when a warning-level event starts'],
                ['camera', 'Camera availability', 'Notify when a camera goes offline or recovers'],
              ] as const).map(([k, label, desc]) => (
                <label key={k} className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
                  <span>
                    <span className="block text-sm font-medium">{label}</span>
                    <span className="block text-xs text-slate-500">{desc}</span>
                  </span>
                  <button
                    role="switch"
                    aria-checked={s.notificationsEnabled[k]}
                    onClick={() => s.setNotificationPref(k, !s.notificationsEnabled[k])}
                    className={cn('relative h-6 w-11 shrink-0 rounded-full transition', s.notificationsEnabled[k] ? 'bg-indigo-600' : 'bg-slate-300')}
                  >
                    <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', s.notificationsEnabled[k] ? 'left-[22px]' : 'left-0.5')} />
                  </button>
                </label>
              ))}
            </div>
          </Card>}
        </div>
        <div className="space-y-4 xl:col-span-4">
          {live && <Card>
            <CardHeader title="Demo simulation" />
            <div className="space-y-3 p-4">
              <dl>
                <KV k="Status" v={s.simRunning ? <span className="text-emerald-700">Running</span> : 'Paused'} />
                <KV k="Simulated clock" v={<span className="font-mono">{fmtTimeSec(s.simNow)}</span>} />
                <KV k="Live steps applied" v={s.simStep} />
              </dl>
              <div>
                <div className="label-xs mb-1">Speed</div>
                <Segmented value={String(s.simSpeed)} onChange={(v) => s.setSimSpeed(Number(v))} options={[{ value: '1', label: '1×' }, { value: '5', label: '5×' }, { value: '15', label: '15×' }]} />
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-secondary" onClick={() => s.setSimRunning(!s.simRunning)}>
                  {s.simRunning ? <><Pause className="h-4 w-4" /> Pause</> : <><Play className="h-4 w-4" /> Resume</>}
                </button>
                <button className="btn-secondary" onClick={s.runSimStep}>
                  <SkipForward className="h-4 w-4" /> Trigger next update
                </button>
                <button className="btn-ghost" onClick={s.resetDemo}>
                  <RotateCcw className="h-4 w-4" /> Reset demo data
                </button>
              </div>
            </div>
          </Card>}
          <Card>
            <CardHeader title={<span className="inline-flex items-center gap-1.5"><Building className="h-4 w-4 text-slate-400" /> Organization</span>} />
            <dl className="p-4 pt-2">
              <KV k="Name" v={ORGANIZATION.name} />
              <KV k="Timezone" v={ORGANIZATION.timezone} />
              <KV k="Plan" v={ORGANIZATION.subscription_plan} />
            </dl>
          </Card>
          <Card className="border-indigo-200 bg-indigo-50/40 p-4">
            <div className="flex gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <p className="text-sm text-slate-700">
                This is a frontend prototype. Camera feeds, AI detections, confidence scores, notifications and video evidence are <b>simulated</b>. Historical demo data covers {fmtDateLong(DATA_START)} – {fmtDateLong(DEMO_TODAY)}. No camera, AI model or backend service is connected.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
