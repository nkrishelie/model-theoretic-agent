import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';

interface ZoomPanFrameProps {
  children: React.ReactNode;
  className?: string;
  hint?: string;
  minScale?: number;
  maxScale?: number;
}

/**
 * Interactive Google-Maps-style zoom & pan frame:
 * - Mouse wheel zooms smoothly toward the cursor position (non-passive wheel listener)
 * - Drag with left mouse button pans the viewport
 * - Buttons in top-right corner for +, -, and Reset 100%
 */
export const ZoomPanFrame: React.FC<ZoomPanFrameProps> = ({
  children,
  className = '',
  hint,
  minScale = 0.4,
  maxScale = 6,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origTx: number; origTy: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origTx: 0,
    origTy: 0,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;

      setScale((prevScale) => {
        const nextScale = Math.max(minScale, Math.min(maxScale, prevScale * factor));
        const ratio = nextScale / prevScale;
        setTx((prevTx) => mx - (mx - prevTx) * ratio);
        setTy((prevTy) => my - (my - prevTy) * ratio);
        return nextScale;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [minScale, maxScale]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origTx: tx,
      origTy: ty,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 3) {
      setTx(dragRef.current.origTx + dx);
      setTy(dragRef.current.origTy + dy);
    }
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
  };

  const resetView = useCallback(() => {
    setScale(1);
    setTx(0);
    setTy(0);
  }, []);

  const zoomBy = useCallback(
    (factor: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      setScale((prev) => {
        const next = Math.max(minScale, Math.min(maxScale, prev * factor));
        const ratio = next / prev;
        setTx((ptx) => cx - (cx - ptx) * ratio);
        setTy((pty) => cy - (cy - pty) * ratio);
        return next;
      });
    },
    [minScale, maxScale]
  );

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      className={`relative overflow-hidden select-none cursor-grab active:cursor-grabbing bg-[#070b13] border border-slate-800 rounded-lg ${className}`}
    >
      <div
        className="w-full h-full origin-top-left"
        style={{
          transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
        }}
      >
        {children}
      </div>

      {/* Zoom Controls Overlay */}
      <div
        className="absolute top-1.5 right-1.5 z-10 flex items-center gap-1 bg-slate-950/85 border border-slate-700/80 rounded-md px-1 py-0.5 backdrop-blur-sm"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => zoomBy(1.25)}
          className="p-0.5 text-slate-300 hover:text-cyan-300"
          title="+"
        >
          <Plus className="w-3 h-3" />
        </button>
        <span className="text-[10px] font-mono text-slate-300 min-w-[32px] text-center">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomBy(1 / 1.25)}
          className="p-0.5 text-slate-300 hover:text-cyan-300"
          title="-"
        >
          <Minus className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={resetView}
          className="p-0.5 text-slate-400 hover:text-cyan-300 border-l border-slate-800 pl-1"
          title="100%"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
      </div>

      {hint && (
        <div className="pointer-events-none absolute bottom-1 left-2 text-[9px] font-mono text-slate-500">
          {hint}
        </div>
      )}
    </div>
  );
};
