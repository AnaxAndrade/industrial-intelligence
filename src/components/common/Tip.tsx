import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';

/** Lightweight hover/focus tooltip rendered in a portal (never clipped). */
export function Tip({ content, children, className }: { content: ReactNode; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const below = r.top < 90;
    setPos({ x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below });
  };
  return (
    <span ref={ref} className={className ?? 'inline-flex'} onMouseEnter={show} onMouseLeave={() => setPos(null)} onFocus={show} onBlur={() => setPos(null)}>
      {children}
      {pos && content && createPortal(<TipBubble {...pos}>{content}</TipBubble>, document.body)}
    </span>
  );
}

function TipBubble({ x, y, below, children }: { x: number; y: number; below: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(x);
  useLayoutEffect(() => {
    const w = ref.current?.offsetWidth ?? 0;
    setLeft(Math.min(Math.max(x, w / 2 + 8), window.innerWidth - w / 2 - 8));
  }, [x]);
  return (
    <div
      ref={ref}
      role="tooltip"
      className="pointer-events-none fixed z-[100] max-w-72 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs leading-snug text-slate-100 shadow-lg"
      style={{ left, top: y, transform: `translate(-50%, ${below ? '0' : '-100%'})` }}
    >
      {children}
    </div>
  );
}

export function InfoTip({ content }: { content: ReactNode }) {
  return (
    <Tip content={content}>
      <span tabIndex={0} role="img" aria-label="More information" className="cursor-help text-slate-400 hover:text-slate-600" onClick={(e) => e.stopPropagation()}>
        <Info className="h-3.5 w-3.5" />
      </span>
    </Tip>
  );
}
