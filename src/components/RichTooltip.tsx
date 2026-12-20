import React, { useRef, useState } from 'react';

interface RichTooltipProps {
  title: string;
  body: string;
  formula?: string;
  children: React.ReactNode;
  className?: string;
  width?: number;
}

/**
 * Instant viewport-aware floating tooltip (uses fixed coords so it is never clipped by overflow-hidden panels).
 */
export const RichTooltip: React.FC<RichTooltipProps> = ({
  title,
  body,
  formula,
  children,
  className = '',
  width = 280,
}) => {
  const triggerRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; top?: number; bottom?: number } | null>(null);

  const handleEnter = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipW = width;
    const left = Math.max(10, Math.min(window.innerWidth - tooltipW - 10, rect.left + rect.width / 2 - tooltipW / 2));
    const preferBelow = rect.bottom + 180 < window.innerHeight;
    if (preferBelow) {
      setPos({ x: left, top: rect.bottom + 8 });
    } else {
      setPos({ x: left, bottom: Math.max(10, window.innerHeight - rect.top + 8) });
    }
  };

  return (
    <div
      ref={triggerRef}
      onMouseEnter={handleEnter}
      onMouseLeave={() => setPos(null)}
      className={`inline-flex ${className}`}
    >
      {children}
      {pos && (
        <div
          className="fixed z-50 max-w-[calc(100vw-20px)] rounded-lg border border-cyan-500/45 bg-[#0b1324]/95 p-2.5 text-[11px] text-slate-200 shadow-2xl shadow-black/70 pointer-events-none backdrop-blur"
          style={{ left: pos.x, top: pos.top, bottom: pos.bottom, width }}
        >
          <div className="font-semibold text-cyan-300 mb-0.5">{title}</div>
          {formula && (
            <div className="font-mono text-[10px] text-emerald-300 bg-slate-950/80 border border-slate-800 rounded px-1.5 py-0.5 mb-1 truncate">
              {formula}
            </div>
          )}
          <div className="text-slate-300 leading-snug whitespace-pre-line break-words">{body}</div>
        </div>
      )}
    </div>
  );
};
