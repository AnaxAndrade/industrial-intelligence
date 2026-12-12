import type { ReviewStatus, RiskState, Severity } from '@/types';

export const RISK_META: Record<RiskState, { label: string; short: string; hex: string; dot: string; text: string; bg: string; border: string; fill: string }> = {
  normal: { label: 'Normal', short: 'Normal', hex: '#10b981', dot: 'bg-emerald-500', text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', fill: 'fill-emerald-500' },
  warning: { label: 'Warning', short: 'At risk', hex: '#f59e0b', dot: 'bg-amber-400', text: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200', fill: 'fill-amber-400' },
  critical: { label: 'Critical', short: 'Critical', hex: '#dc2626', dot: 'bg-red-600', text: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', fill: 'fill-red-600' },
  unavailable: { label: 'Unavailable', short: 'Unavailable', hex: '#94a3b8', dot: 'bg-slate-400', text: 'text-slate-600', bg: 'bg-slate-100', border: 'border-slate-200', fill: 'fill-slate-400' },
};

export const SEVERITY_RANK: Record<Severity, number> = { warning: 1, critical: 2 };

export const REVIEW_META: Record<ReviewStatus, { label: string; cls: string; description: string }> = {
  new: { label: 'New', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200', description: 'Not yet reviewed by a person' },
  acknowledged: { label: 'Acknowledged', cls: 'bg-sky-50 text-sky-700 ring-sky-200', description: 'Seen by a supervisor' },
  investigating: { label: 'Under Investigation', cls: 'bg-violet-50 text-violet-700 ring-violet-200', description: 'Being investigated' },
  confirmed: { label: 'Confirmed', cls: 'bg-orange-50 text-orange-800 ring-orange-200', description: 'Confirmed as an incident by an authorized person' },
  dismissed: { label: 'Dismissed', cls: 'bg-slate-100 text-slate-600 ring-slate-200', description: 'False positive' },
  resolved: { label: 'Resolved', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', description: 'Closed with corrective action' },
};
export const REVIEW_ORDER: ReviewStatus[] = ['new', 'acknowledged', 'investigating', 'confirmed', 'dismissed', 'resolved'];
export const isOpenStatus = (s: ReviewStatus) => s === 'new' || s === 'acknowledged' || s === 'investigating';
