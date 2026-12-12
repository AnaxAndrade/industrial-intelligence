import { useMemo, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { CalendarClock, Info, Minus, Plus, Sparkles, X, XCircle } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import { FACILITY_BY_ID } from '@/data/facilities';
import { DEMO_NOW, DEMO_TODAY } from '@/data/clock';
import { Segmented } from '@/components/common/ui';
import { cn } from '@/utils/cn';

/* ────────────────────────────────────────────────────────────────────────────
 * Mocked automated-reporting setup. Nothing is sent: the schedule lives in
 * memory for the session so the demo can show the activate/deactivate flow.
 * ──────────────────────────────────────────────────────────────────────────── */

type Frequency = 'hourly' | 'daily' | 'weekly' | 'monthly';
type Format = 'pdf' | 'csv' | 'both';

export interface Schedule {
  recipients: string[];
  format: Format;
  frequency: Frequency;
  /** hourly: every N hours · daily: every N days */
  interval: number;
  /** minute past the hour, for hourly */
  minute: number;
  /** HH:MM, for daily / weekly / monthly */
  time: string;
  /** 0 = Sunday … 6 = Saturday */
  weekdays: number[];
  /** 1–28, or 0 = last day of the month */
  monthDay: number;
  startDate: string;
  timezone: string;
}

const DEFAULT_SCHEDULE: Schedule = {
  recipients: [],
  format: 'pdf',
  frequency: 'daily',
  interval: 1,
  minute: 0,
  time: '08:00',
  weekdays: [1],
  monthDay: 1,
  startDate: DEMO_TODAY,
  timezone: 'Local (facility time)',
};

const useAutomatedReporting = create<{ schedule: Schedule | null; setSchedule: (s: Schedule | null) => void }>((set) => ({
  schedule: null,
  setSchedule: (schedule) => set({ schedule }),
}));

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* ── schedule helpers ─────────────────────────────────────────────────────── */

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

function fmtTime12(time: string) {
  const [h, m] = time.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

function listDays(days: number[]) {
  const sorted = WEEK_ORDER.filter((d) => days.includes(d));
  if (sorted.length === 7) return 'every day';
  if (sorted.length === 5 && [1, 2, 3, 4, 5].every((d) => sorted.includes(d))) return 'every weekday';
  if (sorted.length === 2 && sorted.includes(0) && sorted.includes(6)) return 'every weekend';
  const names = sorted.map((d) => DAYS_LONG[d]);
  return 'every ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]);
}

export function describeSchedule(s: Schedule) {
  switch (s.frequency) {
    case 'hourly':
      return `${s.interval === 1 ? 'Every hour' : `Every ${s.interval} hours`} at :${String(s.minute).padStart(2, '0')}`;
    case 'daily':
      return `${s.interval === 1 ? 'Every day' : s.interval === 2 ? 'Every other day' : `Every ${s.interval} days`} at ${fmtTime12(s.time)}`;
    case 'weekly':
      return `${listDays(s.weekdays).replace(/^e/, 'E')} at ${fmtTime12(s.time)}`;
    case 'monthly':
      return `Monthly on the ${s.monthDay === 0 ? 'last day' : ordinal(s.monthDay)} at ${fmtTime12(s.time)}`;
  }
}

function toCron(s: Schedule) {
  const [h, m] = s.time.split(':').map(Number);
  switch (s.frequency) {
    case 'hourly':
      return `${s.minute} ${s.interval === 1 ? '*' : `*/${s.interval}`} * * *`;
    case 'daily':
      return `${m} ${h} ${s.interval === 1 ? '*' : `*/${s.interval}`} * *`;
    case 'weekly':
      return `${m} ${h} * * ${WEEK_ORDER.filter((d) => s.weekdays.includes(d)).join(',')}`;
    case 'monthly':
      return `${m} ${h} ${s.monthDay === 0 ? 'L' : s.monthDay} * *`;
  }
}

/** Next `count` run times on or after the start date (and after the demo "now"). */
function nextRuns(s: Schedule, count = 3): Date[] {
  const [y, mo, d] = s.startDate.split('-').map(Number);
  const start = new Date(y, mo - 1, d);
  const floor = Math.max(start.getTime(), DEMO_NOW);
  const [h, m] = s.time.split(':').map(Number);
  const out: Date[] = [];
  const push = (t: Date) => t.getTime() >= floor && out.push(t);

  if (s.frequency === 'hourly') {
    const t = new Date(start);
    t.setMinutes(s.minute);
    for (let i = 0; out.length < count && i < 24 * 400; i++, t.setHours(t.getHours() + 1)) {
      if (t.getHours() % s.interval === 0) push(new Date(t));
    }
  } else if (s.frequency === 'daily') {
    for (let i = 0; out.length < count && i < 2000; i += s.interval) push(new Date(y, mo - 1, d + i, h, m));
  } else if (s.frequency === 'weekly') {
    for (let i = 0; out.length < count && i < 400; i++) {
      const t = new Date(y, mo - 1, d + i, h, m);
      if (s.weekdays.includes(t.getDay())) push(t);
    }
  } else {
    for (let i = 0; out.length < count && i < 60; i++) {
      const day = s.monthDay === 0 ? new Date(y, mo + i, 0).getDate() : s.monthDay;
      push(new Date(y, mo - 1 + i, day, h, m));
    }
  }
  return out;
}

const fmtRun = (t: Date) =>
  t.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/* ── header button ────────────────────────────────────────────────────────── */

export function AutomatedReportingButton() {
  const schedule = useAutomatedReporting((s) => s.schedule);
  const setSchedule = useAutomatedReporting((s) => s.setSchedule);
  const pushToast = useAppStore((s) => s.pushToast);
  const [open, setOpen] = useState(false);

  if (schedule) {
    return (
      <button
        className="btn no-print border border-red-300 bg-red-50 text-red-700 hover:bg-red-100"
        title={`Active: ${describeSchedule(schedule)} → ${schedule.recipients.length} recipient(s)`}
        onClick={() => {
          setSchedule(null);
          pushToast({ tone: 'info', title: 'Automated reporting deactivated', body: 'No further scheduled reports will be sent.' });
        }}
      >
        <XCircle className="h-4 w-4" /> Deactivate automated reporting
      </button>
    );
  }

  return (
    <>
      <button
        className="btn no-print border border-indigo-200 bg-indigo-50 text-indigo-700 shadow-[0_0_0_3px_rgba(99,102,241,0.12)] hover:bg-indigo-100"
        onClick={() => setOpen(true)}
      >
        <Sparkles className="h-4 w-4" /> Activate automated reporting
      </button>
      {open && (
        <AutomatedReportingDialog
          onCancel={() => setOpen(false)}
          onConfirm={(s) => {
            setSchedule(s);
            setOpen(false);
            pushToast({ tone: 'success', title: 'Automated reporting activated', body: `${describeSchedule(s)} · ${s.recipients.length} recipient(s)` });
          }}
        />
      )}
    </>
  );
}

/** Small header badge shown while a schedule is active. */
export function AutomatedReportingBadge() {
  const schedule = useAutomatedReporting((s) => s.schedule);
  if (!schedule) return null;
  return (
    <span className="no-print inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700" title={toCron(schedule)}>
      <CalendarClock className="h-3.5 w-3.5" /> {describeSchedule(schedule)}
    </span>
  );
}

/* ── dialog ───────────────────────────────────────────────────────────────── */

function AutomatedReportingDialog({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: (s: Schedule) => void }) {
  const facilityId = useAppStore((s) => s.facilityId);
  const module = useAppStore((s) => s.module);
  const [s, setS] = useState<Schedule>(DEFAULT_SCHEDULE);
  const [draft, setDraft] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const patch = (p: Partial<Schedule>) => setS((prev) => ({ ...prev, ...p }));

  const addEmails = (raw: string) => {
    const parts = raw.split(/[\s,;]+/).filter(Boolean);
    const bad = parts.filter((p) => !EMAIL_RE.test(p));
    const good = parts.filter((p) => EMAIL_RE.test(p) && !s.recipients.includes(p));
    if (good.length) patch({ recipients: [...s.recipients, ...good] });
    setEmailError(bad.length ? `Not a valid email: ${bad.join(', ')}` : null);
    setDraft(bad.join(' '));
  };

  const runs = useMemo(() => nextRuns(s), [s]);
  const pendingValid = draft.trim() !== '' && draft.split(/[\s,;]+/).filter(Boolean).every((p) => EMAIL_RE.test(p));
  const recipientCount = s.recipients.length + (pendingValid ? 1 : 0);
  const valid = recipientCount > 0 && (s.frequency !== 'weekly' || s.weekdays.length > 0);
  const scope = facilityId === 'all' ? 'All facilities' : FACILITY_BY_ID.get(facilityId)?.name;
  const moduleLabel = module === 'all' ? 'All modules' : module[0].toUpperCase() + module.slice(1);

  const confirm = () => {
    if (!valid) return;
    const extra = pendingValid ? draft.split(/[\s,;]+/).filter((p) => p && !s.recipients.includes(p)) : [];
    onConfirm({ ...s, recipients: [...s.recipients, ...extra] });
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auto-report-title"
        className="fade-in flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
      >
        {/* header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-1">
          <div>
            <h2 id="auto-report-title" className="text-base font-semibold text-slate-900">Automated reporting</h2>
            <p className="mt-0.5 text-sm text-slate-500">Email this report to your team on a recurring schedule.</p>
          </div>
          <button className="btn-ghost -mr-2 px-1.5" onClick={onCancel} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
          <Field label="Recipients" hint={emailError ? <span className="text-red-600">{emailError}</span> : 'Press Enter or comma to add each address.'}>
            <div
              className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100"
              onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement)?.focus()}
            >
              {s.recipients.map((r) => (
                <span key={r} className="inline-flex items-center gap-1 rounded-md bg-slate-100 py-0.5 pr-1 pl-2 text-xs font-medium text-slate-700">
                  {r}
                  <button aria-label={`Remove ${r}`} className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700" onClick={() => patch({ recipients: s.recipients.filter((x) => x !== r) })}>
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                type="email"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (['Enter', ',', ';', ' ', 'Tab'].includes(e.key) && draft.trim()) {
                    if (e.key !== 'Tab') e.preventDefault();
                    addEmails(draft);
                  } else if (e.key === 'Backspace' && !draft && s.recipients.length) {
                    patch({ recipients: s.recipients.slice(0, -1) });
                  }
                }}
                onBlur={() => draft.trim() && addEmails(draft)}
                onPaste={(e) => {
                  e.preventDefault();
                  addEmails(draft + ' ' + e.clipboardData.getData('text'));
                }}
                placeholder={s.recipients.length ? 'Add another…' : 'name@company.com'}
                className="min-w-[160px] flex-1 border-0 bg-transparent px-1 text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          </Field>

          <Field label="Format">
            <Segmented
              value={s.format}
              onChange={(format) => patch({ format })}
              options={[
                { value: 'pdf', label: 'PDF' },
                { value: 'csv', label: 'CSV' },
                { value: 'both', label: 'PDF + CSV' },
              ]}
            />
          </Field>

          <Field label="Repeat">
            <Segmented
              className="mb-3"
              value={s.frequency}
              onChange={(frequency) => patch({ frequency, interval: 1 })}
              options={[
                { value: 'hourly', label: 'Hourly' },
                { value: 'daily', label: 'Daily' },
                { value: 'weekly', label: 'Weekly' },
                { value: 'monthly', label: 'Monthly' },
              ]}
            />

            {s.frequency === 'hourly' && (
              <Row>
                <span>Every</span>
                <Stepper value={s.interval} min={1} max={12} onChange={(interval) => patch({ interval })} />
                <span>{s.interval === 1 ? 'hour' : 'hours'} at</span>
                <select className="input h-8 cursor-pointer" value={s.minute} onChange={(e) => patch({ minute: Number(e.target.value) })}>
                  {[0, 15, 30, 45].map((m) => (
                    <option key={m} value={m}>:{String(m).padStart(2, '0')}</option>
                  ))}
                </select>
              </Row>
            )}

            {s.frequency === 'daily' && (
              <Row>
                <span>Every</span>
                <Stepper value={s.interval} min={1} max={30} onChange={(interval) => patch({ interval })} />
                <span>{s.interval === 1 ? 'day' : 'days'} at</span>
                <TimeInput value={s.time} onChange={(time) => patch({ time })} />
              </Row>
            )}

            {s.frequency === 'weekly' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1">
                  {WEEK_ORDER.map((d) => {
                    const on = s.weekdays.includes(d);
                    return (
                      <button
                        key={d}
                        aria-pressed={on}
                        onClick={() => patch({ weekdays: on ? s.weekdays.filter((x) => x !== d) : [...s.weekdays, d] })}
                        className={cn(
                          'h-8 w-10 rounded-lg border text-xs font-medium transition',
                          on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
                        )}
                      >
                        {DAYS[d]}
                      </button>
                    );
                  })}
                </div>
                {s.weekdays.length === 0 && <p className="text-xs text-red-600">Pick at least one day.</p>}
                <Row>
                  <span>At</span>
                  <TimeInput value={s.time} onChange={(time) => patch({ time })} />
                </Row>
              </div>
            )}

            {s.frequency === 'monthly' && (
              <Row>
                <span>On the</span>
                <select className="input h-8 cursor-pointer" value={s.monthDay} onChange={(e) => patch({ monthDay: Number(e.target.value) })}>
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>{ordinal(n)}</option>
                  ))}
                  <option value={0}>last day</option>
                </select>
                <span>at</span>
                <TimeInput value={s.time} onChange={(time) => patch({ time })} />
              </Row>
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starting on">
              <input type="date" className="input w-full" min={DEMO_TODAY} value={s.startDate} onChange={(e) => e.target.value && patch({ startDate: e.target.value })} />
            </Field>
            <Field label="Time zone">
              <select className="input w-full cursor-pointer" value={s.timezone} onChange={(e) => patch({ timezone: e.target.value })}>
                {['Local (facility time)', 'UTC', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin'].map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
            </Field>
          </div>
        </div>

        {/* footer: one-line summary, details on demand */}
        <div className="relative flex items-center justify-between gap-3 border-t border-slate-100 px-6 py-3">
          <div className="flex min-w-0 items-center gap-1.5 text-sm text-slate-600">
            <CalendarClock className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="truncate">{describeSchedule(s)}</span>
            <button
              className={cn('shrink-0 rounded-full p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700', showDetails && 'bg-slate-100 text-slate-700')}
              onClick={() => setShowDetails((v) => !v)}
              aria-expanded={showDetails}
              aria-label="Schedule details"
              title="Schedule details"
            >
              <Info className="h-4 w-4" />
            </button>
          </div>
          <div className="flex shrink-0 gap-2">
            <button className="btn-secondary" onClick={onCancel}>Cancel</button>
            <button className="btn-primary" disabled={!valid} onClick={confirm} title={recipientCount === 0 ? 'Add at least one recipient' : undefined}>
              Confirm
            </button>
          </div>

          {showDetails && (
            <div className="fade-in absolute bottom-full left-4 z-10 mb-2 w-80 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-xl">
              <dl className="space-y-1.5">
                <Detail k="Scope" v={`${scope} · ${moduleLabel}`} />
                <Detail k="Format" v={s.format === 'both' ? 'PDF + CSV' : s.format.toUpperCase()} />
                <Detail k="Recipients" v={String(recipientCount)} />
                <Detail k="Cron" v={<code className="font-mono text-[11px]">{toCron(s)}</code>} />
              </dl>
              {runs.length > 0 && (
                <div className="mt-2.5 border-t border-slate-100 pt-2">
                  <div className="mb-1 text-slate-500">Next deliveries</div>
                  <ul className="space-y-0.5 text-slate-700 tabular-nums">
                    {runs.map((r) => <li key={r.getTime()}>{fmtRun(r)}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── small pieces ─────────────────────────────────────────────────────────── */

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-sm font-medium text-slate-700">{label}</div>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function Detail({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-slate-500">{k}</dt>
      <dd className="text-right text-slate-800">{v}</dd>
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">{children}</div>;
}

function TimeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <input type="time" className="input h-8 w-32" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} />;
}

function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n || min));
  return (
    <div className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white">
      <button className="px-2 text-slate-500 hover:text-slate-900 disabled:opacity-40" disabled={value <= min} onClick={() => onChange(clamp(value - 1))} aria-label="Decrease">
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
        className="w-10 [appearance:textfield] border-x border-slate-200 bg-transparent text-center text-sm tabular-nums outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button className="px-2 text-slate-500 hover:text-slate-900 disabled:opacity-40" disabled={value >= max} onClick={() => onChange(clamp(value + 1))} aria-label="Increase">
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
