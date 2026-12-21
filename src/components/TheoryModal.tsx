import React, { useEffect } from 'react';
import { ArrowRight, CheckCircle2, FileCode2, FlaskConical, Sparkles, X, XCircle } from 'lucide-react';
import { Language } from '../engine/types';
import { TheoryAxiomState, UniversalSnapshot } from '../engine/universal/types';
import { MathFormula } from './MathFormula';

interface TheoryModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLean: () => void;
  onOpenRegistry?: (anchorId?: string) => void;
  lang: Language;
  snap: UniversalSnapshot;
  worldTitle: string;
}

export const TheoryModal: React.FC<TheoryModalProps> = ({
  open,
  onClose,
  onOpenLean,
  onOpenRegistry,
  lang,
  snap,
  worldTitle,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeAxioms = snap.axioms.filter(
    (a) => a.status === 'confirmed_practice' || a.status === 'testing'
  );
  const waitingAxioms = snap.axioms.filter((a) => a.status === 'waiting_data');
  const leanPrunedAxioms = snap.axioms.filter(
    (a) => a.status === 'derived_lean' || a.status === 'impossible_lean'
  );
  const refutedAxioms = snap.axioms.filter((a) => a.status === 'refuted');

  const phaseText =
    lang === 'ru'
      ? snap.phase === 'confirmed'
        ? 'принято практикой (есть ∀)'
        : snap.phase === 'testing'
        ? 'тестируется'
        : snap.phase === 'packing'
        ? 'упаковка в Σ_t'
        : 'накопление фактов'
      : snap.phase === 'confirmed'
      ? 'confirmed (∀ proven)'
      : snap.phase === 'testing'
      ? 'testing'
      : snap.phase === 'packing'
      ? 'packing Σ_t'
      : 'accumulating';

  const phaseColor =
    snap.phase === 'confirmed'
      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
      : snap.phase === 'testing'
      ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
      : 'bg-amber-500/20 border-amber-400/50 text-amber-200';

  const renderAxiomCard = (ax: TheoryAxiomState) => {
    const pct = Math.round(ax.confidence * 100);
    const isConfirmed = ax.status === 'confirmed_practice';
    const isDerived = ax.status === 'derived_lean';
    const isImpossible = ax.status === 'impossible_lean';
    const isPruned = isDerived || isImpossible;
    const isRefuted = ax.status === 'refuted';
    const isWaiting = ax.status === 'waiting_data';
    const foundOnData =
      isConfirmed && !(ax.schema.registryLawRu || ax.schema.registryLawEn);
    const isScheme = ax.schema.kind === 'mode2_synthesized' && !foundOnData && isConfirmed;
    const cardTone = foundOnData
      ? 'border-amber-400/70 bg-amber-950/30'
      : isScheme
      ? 'border-sky-400/70 bg-sky-950/30'
      : isConfirmed
      ? 'border-emerald-500/45 bg-emerald-950/20'
      : isDerived
      ? 'border-violet-400/45 bg-violet-950/20'
      : isImpossible
      ? 'border-fuchsia-400/45 bg-fuchsia-950/15'
      : isRefuted
      ? 'border-rose-500/35 bg-rose-950/15'
      : isWaiting
      ? 'border-slate-800/80 bg-slate-950/40 opacity-75'
      : 'border-cyan-500/35 bg-cyan-950/15';
    const badgeTone = foundOnData
      ? 'bg-amber-400/25 text-amber-50 border-amber-300/70'
      : isScheme
      ? 'bg-sky-400/25 text-sky-50 border-sky-300/70'
      : isConfirmed
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/45'
      : isDerived
      ? 'bg-violet-500/20 text-violet-200 border-violet-400/45'
      : isImpossible
      ? 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/45'
      : isRefuted
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/45'
      : isWaiting
      ? 'bg-slate-900 text-slate-400 border-slate-800'
      : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/45';
    const statusLabel =
      lang === 'ru'
        ? foundOnData
          ? 'найдено на данных'
          : isScheme
          ? 'схема режима II'
          : isConfirmed
          ? 'принято практикой'
          : isDerived
          ? 'следствие теории · Lean 4'
          : isImpossible
          ? 'противоречит теории · Lean 4'
          : isRefuted
          ? 'опровергнуто'
          : isWaiting
          ? 'ждет данных'
          : 'тестируется'
        : foundOnData
        ? 'found in data'
        : isScheme
        ? 'mode II scheme'
        : isConfirmed
        ? 'confirmed'
        : isDerived
        ? 'derived · Lean 4'
        : isImpossible
        ? 'impossible · Lean 4'
        : isRefuted
        ? 'refuted'
        : isWaiting
        ? 'waiting'
        : 'testing';

    return (
      <div key={ax.schema.id} className={`rounded-lg border p-3 flex flex-col gap-2 ${cardTone}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="text-sm text-cyan-100 leading-snug min-w-0 flex-1 overflow-x-auto">
            <MathFormula latex={ax.schema.latex} />
          </div>
          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${badgeTone}`}
          >
            {statusLabel} ·{' '}
            {isPruned
              ? lang === 'ru'
                ? '0 опытов'
                : '0 trials'
              : `${ax.trials}/${ax.confirmTarget}`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1 h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800/80">
            <div
              className={`h-full transition-all ${
                isDerived
                  ? 'bg-violet-400'
                  : isImpossible
                  ? 'bg-fuchsia-500'
                  : isRefuted
                  ? 'bg-rose-500'
                  : foundOnData
                  ? 'bg-amber-400'
                  : isScheme
                  ? 'bg-sky-400'
                  : isConfirmed
                  ? 'bg-emerald-400'
                  : 'bg-cyan-400'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span
            className={`font-mono text-xs font-bold w-20 text-right ${
              isDerived
                ? 'text-violet-200'
                : isImpossible
                ? 'text-fuchsia-200'
                : isRefuted
                ? 'text-rose-300'
                : foundOnData
                ? 'text-amber-100'
                : isScheme
                ? 'text-sky-100'
                : isConfirmed
                ? 'text-emerald-300'
                : 'text-cyan-200'
            }`}
          >
            P = {pct}%
          </span>
        </div>

        {foundOnData && (
          <div className="text-[12px] font-semibold text-amber-100 leading-snug">
            {lang === 'ru'
              ? 'Вне справочника: тождество найдено перебором на наблюдениях.'
              : 'Outside the catalog: identity found by search on the observations.'}
          </div>
        )}
        {isScheme && (
          <div className="text-[12px] font-semibold text-sky-100 leading-snug">
            {lang === 'ru'
              ? 'Схема расщепления исполнена на наблюдениях. Справочник только называет результат.'
              : 'The splitting scheme was executed on the observations. The catalog only names the result.'}
          </div>
        )}
        <div className="text-[11px] text-slate-300 leading-snug">
          {lang === 'ru' ? ax.schema.descRu : ax.schema.descEn}
        </div>
        {(isConfirmed || isDerived) && (ax.schema.registryLawRu || ax.schema.registryLawEn) && (
          <button
            onClick={() => onOpenRegistry?.(ax.schema.registryAnchorId)}
            className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950/45 hover:bg-amber-900/55 border border-amber-400/45 text-amber-200 self-start transition"
          >
            ↗{' '}
            {lang === 'ru'
              ? `В справочник: ${ax.schema.registryLawRu}`
              : `Open in encyclopedia: ${ax.schema.registryLawEn}`}
          </button>
        )}
        {isPruned && ax.deduction ? (
          <div className="space-y-1.5">
            <div className="rounded bg-slate-950/80 border border-violet-500/30 px-2.5 py-1.5 text-xs text-slate-100 overflow-x-auto">
              <MathFormula latex={ax.deduction.sequentLatex} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-violet-950/60 border border-violet-500/40 text-violet-200">
                Lean: {ax.deduction.leanTheoremName}
              </span>
              <button
                onClick={() => {
                  onClose();
                  onOpenLean();
                }}
                className="text-[10px] font-mono text-cyan-300 hover:text-cyan-200 underline"
              >
                {lang === 'ru' ? 'Открыть доказательство в Lean 4' : 'Open proof in Lean 4'}
              </button>
            </div>
          </div>
        ) : (
          ax.witness && (
            <div className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-emerald-300 self-start break-all">
              {isRefuted
                ? lang === 'ru'
                  ? `Контрпример: ${ax.witness}`
                  : `Counterexample: ${ax.witness}`
                : lang === 'ru'
                ? `Свидетель: ${ax.witness}`
                : `Witness: ${ax.witness}`}
            </div>
          )
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-xl border border-slate-700 bg-[#0c1220] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-[#0f1624] shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              {lang === 'ru'
                ? 'Открытая теория мира и сопоставление с реестром'
                : 'Discovered World Theory & Registry Matching'}
            </h3>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
              {worldTitle} · t={snap.tick}
            </span>
            <span className={`font-mono text-[10px] px-2 py-0.5 rounded-full border ${phaseColor}`}>
              {phaseText}
            </span>
            {snap.discoveryMode && (
              <span
                className={`font-mono text-[10px] px-2 py-0.5 rounded-full border ${
                  snap.discoveryMode === 'mode2_invention'
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                {snap.discoveryMode === 'mode2_invention'
                  ? lang === 'ru'
                    ? 'Режим II: синтез вне банка'
                    : 'Mode II: synthesis outside bank'
                  : lang === 'ru'
                  ? 'Режим I: упаковка банком теорий'
                  : 'Mode I: theory-bank packing'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {leanPrunedAxioms.length > 0 && (
              <button
                onClick={() => {
                  onClose();
                  onOpenLean();
                }}
                title={
                  lang === 'ru'
                    ? 'В браузере работают сертифицированные правила отсева; этот .lean-файл содержит полные доказательства без sorry для проверки в Lean 4.'
                    : 'The browser executes certified pruning rules; this .lean file contains complete zero-sorry proofs checkable in Lean 4.'
                }
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/45 text-cyan-200 text-[11px] font-medium"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                {lang === 'ru' ? 'Доказательства отсева (.lean)' : 'Pruning proofs (.lean)'}
              </button>
            )}
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-200 p-1 rounded"
              aria-label={lang === 'ru' ? 'Закрыть' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 overflow-y-auto space-y-5 flex-1">
          {snap.recognizedTheory && (
            <div className="rounded-lg border border-red-400/60 bg-red-950/35 px-3.5 py-2.5 space-y-1.5">
              <div className="text-xs font-bold text-red-200 flex flex-wrap items-center gap-2">
                <span>
                  {lang === 'ru'
                    ? `Совпадение с реестром известных теорий: ${snap.recognizedTheory.titleRu}`
                    : `Matched known theory registry: ${snap.recognizedTheory.titleEn}`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(lang === 'ru'
                  ? snap.recognizedTheory.matchedLawsRu
                  : snap.recognizedTheory.matchedLawsEn
                ).map((law, i) => (
                  <span
                    key={i}
                    className="text-[10px] font-mono px-2 py-0.5 rounded bg-red-900/50 border border-red-400/40 text-red-100"
                  >
                    {law}
                  </span>
                ))}
              </div>
              <div className="text-[10px] text-red-200/80 leading-snug">
                {lang === 'ru'
                  ? 'Сам робот выводит только безымянные первопорядковые формулы в сигнатуре Σ; человеческие названия законов присваивает внешний справочник-сопоставитель (реестр известных теорий).'
                  : 'The agent itself only synthesizes unnamed first-order formulas in Σ; human names come strictly from the external post-hoc registry matcher.'}
              </div>
            </div>
          )}

          {snap.verdictBanner && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                snap.verdictBanner.status === 'law_found'
                  ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-200'
                  : snap.verdictBanner.status === 'no_tame_law'
                  ? 'border-rose-500/50 bg-rose-950/30 text-rose-200'
                  : 'border-amber-500/45 bg-amber-950/25 text-amber-200'
              }`}
            >
              {lang === 'ru' ? snap.verdictBanner.textRu : snap.verdictBanner.textEn}
            </div>
          )}

          {/* Section 1: Model Passport & Signature Lattice Evolution */}
          <section className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
              {lang === 'ru'
                ? '1. Паспорт модели и эволюция сигнатуры Σ_t'
                : '1. Model Passport & Signature Lattice Evolution Σ_t'}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] text-slate-400 mb-0.5">
                  {lang === 'ru' ? 'Сигнатура Σ_t' : 'Signature Σ_t'}
                </div>
                <div className="font-mono text-cyan-300 font-semibold break-words">
                  {`{${snap.signature.join(', ')}}`}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] text-slate-400 mb-0.5">
                  {lang === 'ru' ? 'Симметрии |Aut(M_t)|' : 'Symmetries |Aut(M_t)|'}
                </div>
                <div className="font-mono text-emerald-300 font-semibold">{snap.autLabel}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] text-slate-400 mb-0.5">
                  {lang === 'ru' ? 'Определимое замыкание dcl(∅)' : 'Definable closure dcl(∅)'}
                </div>
                <div className="font-mono text-violet-300 font-semibold break-words">
                  {snap.dclElements.length > 0 ? snap.dclElements.join(', ') : '∅'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="text-[10px] text-slate-400 mb-0.5">
                  {lang === 'ru' ? 'Редукт / Факты' : 'Reduct / Facts'}
                </div>
                <div className="font-mono text-amber-200 font-semibold break-words">
                  {snap.droppedFeatures.length > 0
                    ? lang === 'ru'
                      ? `Удалено: ${snap.droppedFeatures.join(', ')}`
                      : `Dropped: ${snap.droppedFeatures.join(', ')}`
                    : lang === 'ru'
                    ? `Фактов: ${snap.factsCollected}, |D|=${snap.totalSymbols}`
                    : `Facts: ${snap.factsCollected}, |D|=${snap.totalSymbols}`}
                </div>
              </div>
            </div>

            {snap.signatureHistory.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-mono">
                  {lang === 'ru' ? 'Решетка сигнатур (история переходов):' : 'Signature lattice (transition history):'}
                </div>
                <div className="space-y-1">
                  {snap.signatureHistory.map((step, idx) => {
                    const tone =
                      step.kind === 'init'
                        ? 'border-slate-700 bg-slate-950/70 text-slate-200'
                        : step.kind === 'pack'
                        ? 'border-indigo-500/45 bg-indigo-950/30 text-indigo-100'
                        : step.kind === 'reduct'
                        ? 'border-amber-500/45 bg-amber-950/25 text-amber-100'
                        : 'border-cyan-500/45 bg-cyan-950/25 text-cyan-100';
                    return (
                      <div
                        key={`${step.tick}-${idx}`}
                        className={`rounded-lg border px-3 py-1.5 text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5 ${tone}`}
                      >
                        <span className="font-mono font-bold">
                          Σ_{idx} (t={step.tick}): {`{${step.signature.join(', ')}}`}
                        </span>
                        <ArrowRight className="w-3 h-3 opacity-60 shrink-0" />
                        <span className="text-slate-300 text-[11px]">
                          {lang === 'ru' ? step.reasonRu : step.reasonEn}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Section 2: Independent Basis of Discovered Theory (Confirmed & Testing) */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {lang === 'ru'
                  ? `2. Независимый базис теории (${activeAxioms.length})`
                  : `2. Independent Basis (${activeAxioms.length})`}
              </div>
              <span className="text-xs text-slate-300">
                <MathFormula latex="P(\varphi \mid D_t) = 1 - \tfrac{1}{n+1}" />
              </span>
            </div>

            {activeAxioms.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400 flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-amber-400 shrink-0" />
                {lang === 'ru'
                  ? `Накоплено ${snap.factsCollected}/${snap.factsRequiredForPacking} фактов — наберите ≥${snap.factsRequiredForPacking} фактов для запуска проверки формул.`
                  : `Collected ${snap.factsCollected}/${snap.factsRequiredForPacking} facts — gather ≥${snap.factsRequiredForPacking} facts to start axiom testing.`}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {activeAxioms.map(renderAxiomCard)}
              </div>
            )}

            {waitingAxioms.length > 0 && snap.factsCollected >= snap.factsRequiredForPacking && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-mono">
                  {lang === 'ru'
                    ? `Ожидают данных (${waitingAxioms.length}):`
                    : `Waiting for data (${waitingAxioms.length}):`}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {waitingAxioms.map(renderAxiomCard)}
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Lean 4 Deductive Filter */}
          {leanPrunedAxioms.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-violet-300 flex items-center gap-1.5">
                  <FileCode2 className="w-3.5 h-3.5" />
                  {lang === 'ru'
                    ? `3. Дедуктивный фильтр Lean 4: следствия и невозможные утверждения (${leanPrunedAxioms.length})`
                    : `3. Lean 4 Deductive Filter: Consequences & Impossibilities (${leanPrunedAxioms.length})`}
                </div>
                <span className="text-[10px] font-mono text-violet-300">
                  {lang === 'ru' ? '0 эмпирических проверок' : '0 empirical trials'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {leanPrunedAxioms.map(renderAxiomCard)}
              </div>
            </section>
          )}

          {/* Section 4: Refuted Hypotheses (P = 0%) */}
          {refutedAxioms.length > 0 && (
            <section className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                <XCircle className="w-3.5 h-3.5" />
                {lang === 'ru'
                  ? `4. Опровергнуто опытом (контрпримеры из мира, P = 0%, всего: ${refutedAxioms.length})`
                  : `4. Refuted by Experience (counterexamples, P = 0%, total: ${refutedAxioms.length})`}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {refutedAxioms.map(renderAxiomCard)}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
