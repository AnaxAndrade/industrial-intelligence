import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, Mail, Radio, ScanSearch, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { PLAN_META, canAccess } from '@/auth/access';
import { SceneSvg, makeScene, scenePersonX } from '@/components/events/VideoPreview';
import { cn } from '@/utils/cn';

export function LoginPage() {
  const session = useAuthStore((s) => s.session);
  const signIn = useAuthStore((s) => s.signIn);
  const navigate = useNavigate();
  const loc = useLocation();
  const from = (loc.state as { from?: string } | null)?.from ?? '/';

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [welcome, setWelcome] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  // Already signed in (busy stays true through the welcome screen after a fresh sign-in)
  if (session && !busy) return <Navigate to={canAccess(session.plan, from) ? from : '/'} replace />;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    // Short pause so a submit reads as a check, not an instant bounce
    setTimeout(() => {
      const s = signIn(email, code);
      if (!s) {
        setBusy(false);
        setError("That email and password don't match. Check both and try again.");
        setShake((n) => n + 1);
        setCode('');
        codeRef.current?.focus();
        return;
      }
      setWelcome(PLAN_META[s.plan].label);
      setTimeout(() => navigate(canAccess(s.plan, from) ? from : '/', { replace: true }), 650);
    }, 450);
  };

  return (
    <div className="flex min-h-screen flex-col bg-white lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <BrandPanel />
      <MobileBanner />

      <div className="flex min-w-0 flex-1 flex-col px-6 pt-6 pb-5 sm:px-10 lg:py-8">
        <div className="flex flex-1 items-center justify-center py-4 lg:py-10">
          <div className="w-full max-w-sm">
            {welcome ? (
              <div className="fade-in text-center" role="status">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <ShieldCheck className="h-6 w-6" />
                </span>
                <h1 className="mt-4 text-xl font-semibold tracking-tight text-slate-900">Welcome back</h1>
                <p className="mt-1 text-sm text-slate-500">Opening your {welcome} workspace…</p>
              </div>
            ) : (
              <>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in</h1>
                <p className="mt-1.5 text-sm text-slate-500">Use the demo account you were given.</p>

                <form onSubmit={submit} className="mt-6 space-y-4 lg:mt-8" noValidate>
                  <div>
                    <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
                      Work email
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="email"
                        type="email"
                        autoComplete="username"
                        autoFocus
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="input h-11 w-full pl-9"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="code" className="mb-1.5 block text-sm font-medium text-slate-700">
                      Password
                    </label>
                    <div key={shake} className={cn('relative', shake > 0 && 'shake')}>
                      <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        ref={codeRef}
                        id="code"
                        type={show ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        aria-invalid={!!error}
                        aria-describedby={error ? 'login-error' : undefined}
                        className={cn('input h-11 w-full pr-10 pl-9', error && 'border-red-300 focus:border-red-400 focus:ring-red-100')}
                      />
                      <button
                        type="button"
                        onClick={() => setShow((v) => !v)}
                        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                        aria-label={show ? 'Hide password' : 'Show password'}
                      >
                        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <p id="login-error" role="alert" className="fade-in rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                      {error}
                    </p>
                  )}

                  <button type="submit" disabled={busy || !email || !code} className="btn-primary h-11 w-full text-sm">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Sign in <ArrowRight className="h-4 w-4" /></>}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-slate-400">Prototype environment · all cameras, detections and data are simulated</p>
      </div>
    </div>
  );
}

function Logo() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-lg shadow-indigo-600/30">
      <ShieldCheck className="h-5 w-5" />
    </span>
  );
}

function BrandPanel() {
  return (
    <aside className="login-grid relative hidden overflow-hidden bg-navy-950 text-slate-300 lg:flex lg:flex-col">
      <div className="pointer-events-none absolute -top-40 -left-40 h-[520px] w-[520px] rounded-full bg-indigo-600/25 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-[420px] w-[420px] rounded-full bg-sky-500/10 blur-3xl" />

      <div className="relative flex items-center gap-2.5 px-10 pt-9 xl:px-14">
        <Logo />
        <div className="leading-tight">
          <div className="text-sm font-semibold text-white">Ergopy Vision</div>
          <div className="text-[10px] tracking-wide text-slate-400 uppercase">Industrial Intelligence</div>
        </div>
      </div>

      <div className="relative flex flex-1 flex-col justify-center px-10 py-10 xl:px-14">
        <h2 className="max-w-lg text-3xl leading-tight font-semibold tracking-tight text-white xl:text-[2.5rem]">
          See risk before it becomes an incident.
        </h2>
        <p className="mt-3 max-w-md text-[15px] text-slate-400">AI safety and ergonomics intelligence for live camera feeds and recorded footage.</p>

        <div className="mt-16 max-w-xl pr-14 xl:pr-20">
          <DetectionVisual />
        </div>
      </div>

      <div className="relative grid gap-5 border-t border-white/5 px-10 py-7 xl:grid-cols-2 xl:px-14">
        <Capability icon={Radio} title="Real-time monitoring" body="Live zone risk, alerts and daily timelines across every camera." />
        <Capability icon={ScanSearch} title="Footage analysis" body="Upload any recording and get a scored safety & ergonomics report." />
      </div>
    </aside>
  );
}

function Capability({ icon: Icon, title, body }: { icon: typeof Radio; title: string; body: string }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-indigo-300 ring-1 ring-white/10">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <div className="text-sm font-medium text-slate-100">{title}</div>
        <div className="mt-0.5 text-xs leading-relaxed text-slate-400">{body}</div>
      </div>
    </div>
  );
}

/** A scene where a forklift approaches a worker, so the proximity alert switches on and off. */
const SCENE_SEED = (() => {
  for (let seed = 1; seed < 500; seed++) {
    const s = makeScene(seed);
    if (s.vehicle && s.vehicleX - s.personX > 45 && s.vehicleX - s.personX < 80 && s.shelves.length <= 3) return seed;
  }
  return 7;
})();

function useDrift() {
  const [drift, setDrift] = useState(0.15);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = performance.now();
    const t = setInterval(() => {
      const phase = ((performance.now() - start) / 9000) * Math.PI * 2;
      setDrift(0.5 - 0.5 * Math.cos(phase)); // smooth back-and-forth 0 → 1 → 0
    }, 50);
    return () => clearInterval(t);
  }, []);
  return drift;
}

/** Positions of the worker and forklift for the current frame, and whether they are too close. */
function useDetection() {
  const scene = useMemo(() => makeScene(SCENE_SEED), []);
  const drift = useDrift();
  const px = scenePersonX(scene, drift);
  const vx = scene.vehicleX - drift * 30;
  const feet = (Math.max(0, vx - (px + 6)) / 14) * 3.28;
  const alert = feet < 8;
  return { scene, drift, px, vx, py: scene.personY, feet, alert, stroke: alert ? '#f87171' : '#34d399' };
}

/** The camera scene with detection boxes and the distance readout drawn over it. */
function DetectionScene({ d }: { d: ReturnType<typeof useDetection> }) {
  const { scene, drift, px, vx, py, feet, stroke } = d;
  return (
        <SceneSvg seed={SCENE_SEED} scene={scene} drift={drift}>
          {/* worker */}
          <rect x={px - 11} y={py - 40} width="22" height="56" fill="none" stroke={stroke} strokeWidth="1" rx="1.5" />
          <rect x={px - 11} y={py - 49} width="46" height="8" fill={stroke} rx="1" />
          <text x={px - 8.5} y={py - 43.2} fontSize="5.4" fontFamily="JetBrains Mono, monospace" fill="#0f172a" fontWeight="600">
            PERSON 0.97
          </text>
          {/* forklift */}
          <rect x={vx - 3} y="99" width="50" height="50" fill="none" stroke="#fbbf24" strokeWidth="1" rx="1.5" />
          <rect x={vx - 3} y="90" width="50" height="8" fill="#fbbf24" rx="1" />
          <text x={vx - 0.5} y="95.8" fontSize="5.4" fontFamily="JetBrains Mono, monospace" fill="#0f172a" fontWeight="600">
            FORKLIFT 0.93
          </text>
          {/* distance */}
          <line x1={px + 11} y1={py - 8} x2={vx - 3} y2={py - 8} stroke={stroke} strokeWidth="0.9" strokeDasharray="2.5 2" />
          <rect x={(px + 11 + vx - 3) / 2 - 14} y={py - 15} width="28" height="8" rx="4" fill="#0f172a" opacity="0.85" />
          <text x={(px + 11 + vx - 3) / 2} y={py - 9.4} fontSize="5.4" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fill={stroke}>
            {feet.toFixed(1)} ft
          </text>
        </SceneSvg>
  );
}

function LiveChip({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-1.5 rounded-md bg-black/55 px-2 py-1 text-[10px] font-semibold tracking-wider text-slate-100 backdrop-blur', className)}>
      <span className="relative flex h-1.5 w-1.5">
        <span className="pulse-ring absolute inset-0 rounded-full bg-red-500" />
        <span className="relative h-1.5 w-1.5 rounded-full bg-red-500" />
      </span>
      LIVE<span className={cn(compact && 'hidden sm:inline')}> · CAM-07 · LOADING DOCK</span>
    </div>
  );
}

function AlertChip({ alert, className }: { alert: boolean; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-md px-2 py-1 text-[10px] font-semibold tracking-wider uppercase backdrop-blur transition-all duration-300',
        alert ? 'translate-y-0 bg-red-600/90 text-white opacity-100' : 'translate-y-1 bg-black/40 text-slate-300 opacity-0',
        className,
      )}
    >
      Proximity alert
    </div>
  );
}

/** Mobile & tablet: a compact banner (about a third of the screen) with the live scene behind the headline. */
function MobileBanner() {
  const d = useDetection();
  return (
    <header className="relative h-[30vh] max-h-[280px] min-h-[200px] shrink-0 overflow-hidden bg-navy-950 lg:hidden">
      <div className="absolute inset-0 sm:left-auto sm:aspect-video">
        <DetectionScene d={d} />
      </div>
      {/* Fade the scene into navy behind the text: from the top on phones, from the left on tablets */}
      <div className="absolute inset-0 bg-gradient-to-b from-navy-950 via-navy-950/70 to-navy-950/0 sm:bg-gradient-to-r sm:via-navy-950/80 sm:to-navy-950/0" />
      <div className="login-grid absolute inset-0 opacity-60" />
      <div className="relative flex h-full flex-col px-6 pt-5 pb-4 sm:px-10">
        <div className="flex items-center gap-2.5">
          <Logo />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-sm font-semibold text-white">Ergopy Vision</div>
            <div className="text-[10px] tracking-wide text-slate-400 uppercase">Industrial Intelligence</div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row-reverse sm:items-center">
            <LiveChip compact />
            <AlertChip alert={d.alert} />
          </div>
        </div>
        <h2 className="mt-4 max-w-[17rem] text-xl leading-snug font-semibold tracking-tight text-white sm:max-w-xs sm:text-2xl">See risk before it becomes an incident.</h2>
      </div>
    </header>
  );
}

function DetectionVisual() {
  const d = useDetection();
  const { alert } = d;
  return (
    <div className="relative">
      <div className={cn('relative aspect-video overflow-hidden rounded-xl bg-slate-900 ring-1 transition-shadow duration-500', alert ? 'shadow-[0_0_0_1px_rgba(248,113,113,0.5),0_20px_60px_-15px_rgba(239,68,68,0.45)] ring-red-400/40' : 'shadow-2xl shadow-black/40 ring-white/10')}>
        <DetectionScene d={d} />
        <LiveChip className="absolute top-3 left-3" />
        <AlertChip alert={alert} className="absolute bottom-3 left-3" />
      </div>

      <ReportCard />
    </div>
  );
}

function ReportCard() {
  const rows: [string, number, string][] = [
    ['Vehicle proximity', 78, 'bg-red-500'],
    ['PPE compliance', 34, 'bg-amber-400'],
    ['Posture · REBA 7', 56, 'bg-orange-500'],
  ];
  return (
    <div className="absolute -top-14 -right-12 w-56 rounded-xl border border-white/10 bg-white p-3.5 text-slate-900 shadow-2xl shadow-black/50 xl:-right-16">
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">Footage report</div>
        <div className="font-mono text-[10px] text-slate-400">FA-1043</div>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <ScoreRing value={62} />
        <div className="min-w-0">
          <div className="text-sm font-semibold">High risk</div>
          <div className="text-[11px] text-slate-500">11 findings · 3 critical</div>
        </div>
      </div>
      <div className="mt-3 space-y-1.5">
        {rows.map(([label, v, tone]) => (
          <div key={label}>
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>{label}</span>
              <span className="tabular-nums">{v}</span>
            </div>
            <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-slate-100">
              <div className={cn('h-full rounded-full', tone)} style={{ width: `${v}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScoreRing({ value }: { value: number }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 42 42" className="h-11 w-11 shrink-0 -rotate-90">
      <circle cx="21" cy="21" r={r} fill="none" stroke="#f1f5f9" strokeWidth="4.5" />
      <circle cx="21" cy="21" r={r} fill="none" stroke="#ea580c" strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${(value / 100) * c} ${c}`} />
      <text x="21" y="21" transform="rotate(90 21 21)" textAnchor="middle" dominantBaseline="central" fontSize="12" fontWeight="700" fill="#0f172a">
        {value}
      </text>
    </svg>
  );
}
