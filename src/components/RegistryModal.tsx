import React, { useEffect } from 'react';
import { BookOpen, CheckCircle2, X } from 'lucide-react';
import { Language } from '../engine/types';
import { CLASSICAL_THEORY_CATALOG } from '../engine/universal/theoryRegistry';
import { MathFormula } from './MathFormula';

interface RegistryModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  focusAnchorId?: string | null;
  activeTheoryAnchorId?: string | null;
  activeAnchorIds: Set<string>;
}

export const RegistryModal: React.FC<RegistryModalProps> = ({
  open,
  onClose,
  lang,
  focusAnchorId,
  activeTheoryAnchorId,
  activeAnchorIds,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !focusAnchorId) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`reg-anchor-${focusAnchorId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, focusAnchorId]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-xl border border-slate-700 bg-[#0c1220] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-[#0f1624] shrink-0">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-amber-300" />
            <h3 className="text-sm font-semibold text-slate-100">
              {lang === 'ru'
                ? 'Справочник классических теорий (внешний реестр)'
                : 'Classical Theory Encyclopedia (External Registry)'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1 rounded"
            aria-label={lang === 'ru' ? 'Закрыть' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          <div className="rounded-lg border border-amber-500/35 bg-amber-950/20 px-3 py-2 text-[11px] text-amber-100/90 leading-relaxed">
            {lang === 'ru'
              ? 'Этот справочник полностью изолирован от самого агента: робот выводит только безымянные первопорядковые формулы в своей сигнатуре Σ. Когда подтвержденная формула совпадает со статьей реестра, рядом появляется ссылка «↗ В справочник», открывающая ее классическую учебниковую запись.'
              : 'This encyclopedia is completely isolated from the agent itself: the agent only discovers unnamed first-order formulas in its signature Σ. Whenever a confirmed formula matches a catalog entry, a link jumps directly to its classical textbook statement here.'}
          </div>

          {CLASSICAL_THEORY_CATALOG.map((theory) => {
            const isActiveTheory = activeTheoryAnchorId === theory.id;
            return (
              <section
                key={theory.id}
                id={`reg-anchor-${theory.id}`}
                className={`rounded-xl border p-3.5 space-y-2.5 transition ${
                  isActiveTheory
                    ? 'border-red-400/60 bg-red-950/15'
                    : 'border-slate-800 bg-slate-950/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                      {lang === 'ru' ? theory.titleRu : theory.titleEn}
                      {isActiveTheory && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-red-600/80 text-white">
                          {lang === 'ru' ? 'Распознано сейчас' : 'Matched now'}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {lang === 'ru' ? theory.summaryRu : theory.summaryEn}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
                    {lang === 'ru' ? theory.branchRu : theory.branchEn}
                  </span>
                </div>

                <div className="space-y-2">
                  {theory.axioms.map((ax) => {
                    const isFocused = focusAnchorId === ax.anchorId;
                    const isMatched = activeAnchorIds.has(ax.anchorId);
                    return (
                      <div
                        key={ax.anchorId}
                        id={`reg-anchor-${ax.anchorId}`}
                        className={`rounded-lg border p-3 space-y-1.5 transition ${
                          isFocused
                            ? 'border-amber-400 bg-amber-950/35 ring-2 ring-amber-400/60'
                            : isMatched
                            ? 'border-emerald-500/45 bg-emerald-950/20'
                            : 'border-slate-800/90 bg-[#0b1120]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-cyan-200 flex items-center gap-1.5">
                            {isMatched && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                            {lang === 'ru' ? ax.nameRu : ax.nameEn}
                          </span>
                          <span className="text-[9px] font-mono text-slate-500">#{ax.anchorId}</span>
                        </div>
                        <div className="text-sm text-amber-100 bg-slate-950/80 border border-slate-800 rounded px-2.5 py-1.5 overflow-x-auto">
                          <MathFormula latex={ax.classicLatex} />
                        </div>
                        <div className="text-[10px] text-slate-300">
                          <span className="text-indigo-300 font-semibold">
                            {lang === 'ru' ? 'В слепой сигнатуре агента: ' : 'In blind agent signature: '}
                          </span>
                          {lang === 'ru' ? ax.blindPatternRu : ax.blindPatternEn}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {lang === 'ru' ? ax.noteRu : ax.noteEn}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
