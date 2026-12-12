import { useState } from 'react';
import { Check, CheckCheck, Search, ShieldAlert, XCircle, RotateCcw, MessageSquarePlus } from 'lucide-react';
import type { ReviewStatus, RiskEvent } from '@/types';
import { useAppStore } from '@/stores/appStore';
import { cn } from '@/utils/cn';

const ACTIONS: { status: ReviewStatus; label: string; icon: typeof Check; tone: string; from: ReviewStatus[] }[] = [
  { status: 'acknowledged', label: 'Acknowledge', icon: Check, tone: 'btn-primary', from: ['new'] },
  { status: 'investigating', label: 'Investigate', icon: Search, tone: 'btn-secondary', from: ['new', 'acknowledged'] },
  { status: 'confirmed', label: 'Confirm', icon: ShieldAlert, tone: 'btn-secondary', from: ['acknowledged', 'investigating'] },
  { status: 'resolved', label: 'Resolve', icon: CheckCheck, tone: 'btn-secondary', from: ['acknowledged', 'investigating', 'confirmed'] },
  { status: 'dismissed', label: 'Dismiss', icon: XCircle, tone: 'btn-ghost', from: ['new', 'acknowledged', 'investigating'] },
  { status: 'acknowledged', label: 'Reopen', icon: RotateCcw, tone: 'btn-secondary', from: ['dismissed', 'resolved'] },
];

export function ReviewActions({ event, layout = 'wrap', showNotes = true }: { event: RiskEvent; layout?: 'wrap' | 'stack'; showNotes?: boolean }) {
  const update = useAppStore((s) => s.updateEventStatus);
  const addNote = useAppStore((s) => s.addNote);
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const available = ACTIONS.filter((a) => a.from.includes(event.status));

  return (
    <div className="space-y-2">
      <div className={cn('flex gap-2', layout === 'stack' ? 'flex-col' : 'flex-wrap')}>
        {available.map((a) => (
          <button key={a.label} className={cn(a.tone, layout === 'stack' && 'justify-start')} onClick={() => update(event.id, a.status, note.trim() || undefined)}>
            <a.icon className="h-4 w-4" /> {a.label}
          </button>
        ))}
        {showNotes && (
          <button className={cn('btn-ghost', layout === 'stack' && 'justify-start')} onClick={() => setNoteOpen((o) => !o)}>
            <MessageSquarePlus className="h-4 w-4" /> Add note
          </button>
        )}
      </div>
      {showNotes && noteOpen && (
        <div className="fade-in space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Supervisor note — e.g. findings, corrective action, people contacted…"
            className="input h-auto w-full py-2"
          />
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setNoteOpen(false)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!note.trim()}
              onClick={() => {
                addNote(event.id, note.trim());
                setNote('');
                setNoteOpen(false);
              }}
            >
              Save note
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
