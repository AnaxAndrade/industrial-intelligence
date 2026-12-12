import type { ReactNode } from 'react';
import { ChevronDown, Inbox, Loader2, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { cn } from '@/utils/cn';
import { InfoTip } from './Tip';

export function Card({ children, className, ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('card min-w-0', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, actions, info, className }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; info?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 pb-2', className)}>
      <div className="min-w-0">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          {title}
          {info && <InfoTip content={info} />}
        </h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type Tone = 'neutral' | 'normal' | 'warning' | 'critical' | 'unavailable' | 'primary';
const TONE_BAR: Record<Tone, string> = {
  neutral: 'bg-slate-300',
  primary: 'bg-indigo-500',
  normal: 'bg-emerald-500',
  warning: 'bg-amber-400',
  critical: 'bg-red-600',
  unavailable: 'bg-slate-400',
};

export function MetricCard({
  label,
  value,
  sub,
  tone = 'neutral',
  info,
  onClick,
  active,
  loading,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  info?: ReactNode;
  onClick?: () => void;
  active?: boolean;
  loading?: boolean;
  className?: string;
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      className={cn('card min-w-0 px-4 py-3.5 text-left transition', onClick && 'cursor-pointer hover:border-slate-300', active && 'border-indigo-300 ring-2 ring-indigo-500/30', className)}
    >
      <div className="flex items-center gap-1.5 text-[13px] text-slate-500">
        {tone !== 'neutral' && <span className={cn('h-2 w-2 shrink-0 rounded-full', TONE_BAR[tone])} />}
        <span className="truncate">{label}</span>
        {info && <InfoTip content={info} />}
      </div>
      {loading ? <Skeleton className="mt-2 h-7 w-16" /> : <div className="mt-1.5 text-[26px] leading-tight font-semibold tracking-tight text-slate-900 tabular-nums">{value}</div>}
      {sub && <div className="mt-1 truncate text-xs text-slate-500">{sub}</div>}
    </Comp>
  );
}

/** Directional change. `goodWhenDown` = a decrease is an improvement (e.g. incidents). */
export function Delta({ value, goodWhenDown = true, suffix = '%', label }: { value: number | null; goodWhenDown?: boolean; suffix?: string; label?: string }) {
  if (value === null || !isFinite(value)) return <span className="text-xs text-slate-400">—</span>;
  const flat = Math.abs(value) < 0.5;
  const up = value > 0;
  const good = flat ? null : goodWhenDown ? !up : up;
  const Icon = flat ? Minus : up ? TrendingUp : TrendingDown;
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs font-medium tabular-nums', good === null ? 'text-slate-500' : good ? 'text-emerald-600' : 'text-orange-600')}>
      <Icon className="h-3.5 w-3.5" />
      {up ? '+' : ''}
      {value.toFixed(1)}
      {suffix}
      {label && <span className="ml-1 font-normal text-slate-500">{label}</span>}
    </span>
  );
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  icon: Icon,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; disabled?: boolean }[];
  label?: string;
  className?: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <label className={cn('relative inline-flex items-center', className)}>
      {label && <span className="sr-only">{label}</span>}
      {Icon && <Icon className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-400" />}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={cn('input w-full cursor-pointer appearance-none pr-8', Icon && 'pl-8')}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-slate-400" />
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; title?: string }[];
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <div role="tablist" className={cn('inline-flex rounded-lg border border-slate-200 bg-slate-100/70 p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md font-medium whitespace-nowrap transition',
            size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm',
            value === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, body, action, className }: { icon?: React.ComponentType<{ className?: string }>; title: string; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-10 text-center', className)}>
      <span className="mb-3 rounded-full bg-slate-100 p-3 text-slate-400">
        <Icon className="h-5 w-5" />
      </span>
      <p className="text-sm font-medium text-slate-800">{title}</p>
      {body && <p className="mt-1 max-w-sm text-xs text-slate-500">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-slate-200/70', className)} />;
}

export function LoadingBlock({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex items-center justify-center gap-2 py-12 text-sm text-slate-500', className)}>
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, meta }: { title: string; subtitle?: ReactNode; actions?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {meta}
        </div>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('card mb-4 flex flex-wrap items-center gap-2 p-2.5', className)}>{children}</div>;
}

export function KV({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
      <dt className="shrink-0 text-slate-500">{k}</dt>
      <dd className="min-w-0 text-right font-medium text-slate-800">{v}</dd>
    </div>
  );
}
