import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FastForward,
  FileCode2,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  StepForward,
  Target,
  Zap,
} from 'lucide-react';
import {
  FINITE_SYMBOLS,
  FiniteAlgebraLabEngine,
  FiniteConfig,
  FiniteWorldType,
  ReceptorHorizon,
} from '../engine/finiteAlgebra';
import { Language } from '../engine/types';
import { LeanModal } from './LeanModal';

interface FiniteRingLabProps {
  lang: Language;
}

export const FiniteRingLab: React.FC<FiniteRingLabProps> = ({ lang }) => {
  const [config, setConfig] = useState<FiniteConfig>({
    worldType: 'Z4',
    noiseFeature: false,
    horizon: 'full_4',
    seed: 42,
  });
  const [autoRun, setAutoRun] = useState(false);
  const [godsEye, setGodsEye] = useState(false);
  const [showLean, setShowLean] = useState(false);
  const [, setVersion] = useState(0);

  const engineRef = useRef(new FiniteAlgebraLabEngine(config));
  const forceRender = useCallback(() => setVersion((v) => v + 1), []);

  const resetWith = useCallback(
    (next: FiniteConfig) => {
      setAutoRun(false);
      setConfig(next);
      engineRef.current = new FiniteAlgebraLabEngine(next);
      forceRender();
    },
    [forceRender]
  );

  const handleStep = useCallback(() => {
    engineRef.current.stepAgent();
    forceRender();
  }, [forceRender]);

  const handleComplete = useCallback(() => {
    setAutoRun(false);
    let guard = 0;
    while (!engineRef.current.isComplete() && guard < 36) {
      engineRef.current.stepAgent();
      guard++;
    }
    forceRender();
  }, [forceRender]);

  useEffect(() => {
    if (!autoRun) return;
    const id = setInterval(() => {
      if (engineRef.current.isComplete()) {
        setAutoRun(false);
        return;
      }
      engineRef.current.stepAgent();
      forceRender();
    }, 450);
    return () => clearInterval(id);
  }, [autoRun, forceRender]);

  const eng = engineRef.current;
  const plan = eng.planNextExperiment();
  const addT = eng.getAddTable();
  const mulT = eng.getMulTable();
  const c0 = eng.getC0();
  const c1 = eng.getC1();
  const auts = eng.getAutomorphismsFormatted();
  const orbits = eng.getOrbits();
  const dcl = eng.getDcl();
  const hypotheses = eng.getHypotheses();
  const sigHist = eng.getSigHistory();
  const activeSig = eng.getActiveSignatureSymbols();
  const lastFrame = eng.getLastFrame();
  const verdict = eng.getClassificationVerdict(lang);
  const horizon = eng.getHorizon();
  const visibleIndices = eng.getVisibleIndices();
  const visSet = new Set(visibleIndices);

  const renderLabel = (idx: number) => {
    const sym = FINITE_SYMBOLS[idx];
    const tag = sym === c0 ? ' (c₀)' : sym === c1 ? ' (c₁)' : '';
    const truth = godsEye ? ` [${eng.getTrueLabel(idx)}]` : '';
    return `${sym}${tag}${truth}`;
  };

  const renderBits = (bits: number[], label: string, activeColor: string) => (
    <div className="flex flex-col items-center gap-1">
      <span className="text-[10px] font-mono text-slate-400">{label}</span>
      <div className="flex gap-1">
        {bits.map((b, idx) => (
          <div
            key={idx}
            className={`w-7 h-7 rounded border font-mono text-xs flex items-center justify-center transition ${
              b === 1
                ? `${activeColor} font-bold shadow-sm`
                : 'bg-slate-950 border-slate-800 text-slate-600'
            }`}
            title={`${FINITE_SYMBOLS[idx]}: bit=${b}`}
          >
            {b}
          </div>
        ))}
      </div>
    </div>
  );

  const renderTable = (op: '+' | '*', table: (number | null)[][], title: string, accent: string) => (
    <div className="rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className={`text-xs font-semibold uppercase tracking-wider ${accent}`}>{title}</h3>
        <span className="text-[11px] font-mono text-slate-400">
          {table.flat().filter((v) => v !== null).length} / 16
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs font-mono border-collapse">
          <thead>
            <tr>
              <th className="p-2 border border-slate-800 bg-slate-950 text-slate-400">
                {op === '+' ? 'F₁' : 'F₂'}
              </th>
              {FINITE_SYMBOLS.map((_, j) => (
                <th
                  key={j}
                  className={`p-2 border border-slate-800 bg-slate-950 ${
                    visSet.has(j) ? 'text-slate-200' : 'text-slate-600'
                  }`}
                >
                  {renderLabel(j)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FINITE_SYMBOLS.map((rowSym, i) => (
              <tr key={rowSym}>
                <th
                  className={`p-2 border border-slate-800 bg-slate-950 text-left ${
                    visSet.has(i) ? 'text-slate-200' : 'text-slate-600'
                  }`}
                >
                  {renderLabel(i)}
                </th>
                {FINITE_SYMBOLS.map((colSym, j) => {
                  const val = table[i][j];
                  const inWindow = visSet.has(i) && visSet.has(j);
                  const isPlanned =
                    !eng.isComplete() && plan.op === op && plan.a === rowSym && plan.b === colSym && inWindow;
                  const isZeroDiv =
                    op === '*' &&
                    val !== null &&
                    c0 !== null &&
                    rowSym !== c0 &&
                    colSym !== c0 &&
                    FINITE_SYMBOLS[val] === c0;
                  return (
                    <td key={colSym} className="p-0 border border-slate-800">
                      <button
                        disabled={!inWindow}
                        onClick={() => {
                          eng.probe(op, i, j);
                          forceRender();
                        }}
                        className={`w-full h-10 px-2 transition flex items-center justify-center ${
                          !inWindow
                            ? 'bg-slate-950/90 text-slate-700 cursor-not-allowed opacity-50'
                            : isZeroDiv
                            ? 'bg-rose-500/25 text-rose-200 font-bold'
                            : val !== null
                            ? 'bg-slate-900/80 text-cyan-200 hover:bg-slate-800'
                            : isPlanned
                            ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-inset ring-cyan-400 font-bold'
                            : 'bg-slate-950/60 text-slate-600 hover:bg-slate-900 hover:text-slate-300'
                        }`}
                        title={
                          inWindow
                            ? `${op === '+' ? 'F₁' : 'F₂'}(${rowSym}, ${colSym})`
                            : lang === 'ru'
                            ? 'Вне текущего окна ленты рецептора — сдвиньте окно ← / →'
                            : 'Outside current receptor window — shift ← / →'
                        }
                      >
                        {val !== null
                          ? godsEye
                            ? `${FINITE_SYMBOLS[val]} [${eng.getTrueLabel(val)}]`
                            : FINITE_SYMBOLS[val]
                          : isPlanned
                          ? '?'
                          : '·'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-3 p-4 max-w-[1600px] w-full mx-auto">
      {/* Control strip */}
      <div className="rounded-xl border border-slate-800 bg-[#0f1624] p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md overflow-hidden border border-slate-700 bg-slate-900">
            {(['Z4', 'F4'] as FiniteWorldType[]).map((wt) => (
              <button
                key={wt}
                onClick={() => resetWith({ ...config, worldType: wt })}
                className={`px-3 py-1.5 font-mono transition ${
                  config.worldType === wt
                    ? 'bg-cyan-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {wt === 'Z4'
                  ? lang === 'ru'
                    ? 'Мир A (Z/4Z)'
                    : 'World A (Z/4Z)'
                  : lang === 'ru'
                  ? 'Мир B (F₄)'
                  : 'World B (F₄)'}
              </button>
            ))}
          </div>

          <div className="flex rounded-md overflow-hidden border border-slate-700 bg-slate-900">
            {(['full_4', 'window_2'] as ReceptorHorizon[]).map((h) => (
              <button
                key={h}
                onClick={() => resetWith({ ...config, horizon: h })}
                className={`px-2.5 py-1.5 transition ${
                  horizon === h
                    ? 'bg-indigo-600 text-white font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {h === 'full_4'
                  ? lang === 'ru'
                    ? 'Лента: охват 4/4'
                    : 'Tape: full 4/4'
                  : lang === 'ru'
                  ? 'Лента: окно 2/4'
                  : 'Tape: window 2/4'}
              </button>
            ))}
          </div>

          <button
            onClick={handleStep}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white font-semibold"
          >
            <StepForward className="w-4 h-4" />
            {lang === 'ru' ? 'Ход агента (+1 опыт)' : 'Agent Step (+1 probe)'}
          </button>

          <button
            onClick={() => setAutoRun((r) => !r)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border ${
              autoRun
                ? 'bg-rose-600/80 border-rose-500 text-white'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {autoRun ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
            {autoRun ? (lang === 'ru' ? 'Пауза' : 'Pause') : lang === 'ru' ? 'Авто-шаги' : 'Auto-step'}
          </button>

          <button
            onClick={handleComplete}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-indigo-200"
          >
            <FastForward className="w-3.5 h-3.5" />
            {lang === 'ru' ? 'Познать все' : 'Complete'}
          </button>

          <button
            onClick={() => resetWith({ ...config, seed: config.seed + 7 })}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {lang === 'ru' ? 'Новый шифр' : 'New cipher'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => resetWith({ ...config, noiseFeature: !config.noiseFeature })}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md border ${
              config.noiseFeature
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            {lang === 'ru' ? 'Шумовой бит (редукт)' : 'Noise bit (reduct)'}
          </button>

          <button
            onClick={() => setGodsEye((g) => !g)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md border ${
              godsEye
                ? 'bg-violet-600/30 border-violet-400 text-violet-200'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            {godsEye ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {lang === 'ru' ? 'Глаз Бога' : "God's Eye"}
          </button>

          <button
            onClick={() => setShowLean(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/50 text-cyan-200"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Lean 4
          </button>
        </div>
      </div>

      {/* Visible Binary Receptor Tape Panel */}
      <section className="rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-md">
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
            {lang === 'ru'
              ? 'Рецептор-лента (кадр из 13–14 бит)'
              : 'Receptor Tape (13–14 bit frame)'}
          </div>
          <p className="text-[11px] text-slate-400">
            {horizon === 'full_4'
              ? lang === 'ru'
                ? 'Полный охват: 4 бита на слот покрывают все 4 элемента конечного мира. Ни имен операций, ни чисел агент не получает — только биты канала и слотов.'
                : 'Full coverage: 4 bits per slot span all 4 elements of the finite world. No op names or numbers are passed — only raw channel and slot bits.'
              : lang === 'ru'
              ? 'Ограниченное окно (2/4): лента видит только 2 соседних элемента мира. Сдвигайте окно, чтобы обойти всю конечную вселенную.'
              : 'Limited window (2/4): tape covers only 2 elements at a time. Slide the window to reach the rest of the world.'}
          </p>
          {horizon === 'window_2' && (
            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={() => {
                  eng.shiftWindow(-1);
                  forceRender();
                }}
                disabled={eng.getWindowOffset() === 0}
                className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                {lang === 'ru' ? 'Окно ←' : 'Shift ←'}
              </button>
              <span className="text-[11px] font-mono text-indigo-300">
                [{visibleIndices.map((i) => FINITE_SYMBOLS[i]).join(', ')}]
              </span>
              <button
                onClick={() => {
                  eng.shiftWindow(1);
                  forceRender();
                }}
                disabled={eng.getWindowOffset() >= 2}
                className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200 disabled:opacity-40"
              >
                {lang === 'ru' ? 'Окно →' : 'Shift →'}
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-4">
          {lastFrame ? (
            <>
              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-mono text-slate-400">
                  {lang === 'ru' ? 'Канал' : 'Chan'}
                </span>
                <div
                  className={`w-9 h-7 rounded border font-mono text-xs flex items-center justify-center font-bold ${
                    lastFrame.channelBit === 0
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                  }`}
                >
                  {lastFrame.channelBit}
                </div>
              </div>
              {renderBits(
                lastFrame.slotA,
                lang === 'ru' ? 'Вход A (4 бита)' : 'Input A (4b)',
                'bg-blue-500/25 border-blue-400 text-blue-200'
              )}
              {renderBits(
                lastFrame.slotB,
                lang === 'ru' ? 'Вход B (4 бита)' : 'Input B (4b)',
                'bg-violet-500/25 border-violet-400 text-violet-200'
              )}
              <span className="text-slate-500 font-mono pb-1.5">→</span>
              {renderBits(
                lastFrame.slotOut,
                lang === 'ru' ? 'Отклик Z (4 бита)' : 'Output Z (4b)',
                'bg-emerald-500/25 border-emerald-400 text-emerald-200'
              )}
              {lastFrame.noiseBit !== null && (
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] font-mono text-amber-400">Tag</span>
                  <div className="w-7 h-7 rounded border bg-amber-500/20 border-amber-400 text-amber-200 font-mono text-xs flex items-center justify-center font-bold">
                    {lastFrame.noiseBit}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-slate-500 italic font-mono">
              {lang === 'ru'
                ? 'Сделайте первый опыт («Ход агента» или клик в таблицу), чтобы увидеть битовый кадр ленты.'
                : 'Make a first probe ("Agent Step" or click a cell) to inspect the raw bit frame.'}
            </div>
          )}
        </div>
      </section>

      {/* Planned experiment + Classifier Verdict banner */}
      <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-cyan-200">
          <Target className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="font-semibold">
            {lang === 'ru' ? 'План опыта:' : 'Planned probe:'}
          </span>
          <span className="text-slate-200">{lang === 'ru' ? plan.reasonRu : plan.reasonEn}</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span
            className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 cursor-help"
            title={
              lang === 'ru'
                ? 'Размер группы автоморфизмов редукта <M; F₁> (до учета канала F₂)'
                : 'Automorphism group size of reduct <M; F₁> (before observing F₂)'
            }
          >
            |Aut(F₁)| = {eng.getAutSizeAddOnly()}
          </span>
          <span
            className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 cursor-help"
            title={
              lang === 'ru'
                ? 'Точный размер группы автоморфизмов <M; F₁, F₂> (перебор всех 24 биекций S₄)'
                : 'Exact automorphism group size of <M; F₁, F₂> (all 24 bijections in S₄)'
            }
          >
            |Aut(F₁,F₂)| = {eng.getAutSizeFull()}
          </span>
          <span
            className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/40 text-indigo-300 cursor-help"
            title={
              lang === 'ru'
                ? 'Определимое замыкание dcl(∅): элементы в одноэлементных орбитах Aut'
                : 'Definable closure dcl(∅): singleton Aut-orbits'
            }
          >
            dcl(∅) = {`{${dcl.join(', ')}}`}
          </span>
        </div>
      </div>

      {/* Two Cayley tables side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderTable(
          '+',
          addT,
          lang === 'ru' ? 'Канал 0: таблица операции F₁' : 'Channel 0: table for operation F₁',
          'text-cyan-300'
        )}
        {renderTable(
          '*',
          mulT,
          lang === 'ru' ? 'Канал 1: таблица операции F₂' : 'Channel 1: table for operation F₂',
          'text-indigo-300'
        )}
      </div>

      {/* Bottom row: Exact S4 Automorphisms + Signature-matched Axiom Library */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-col gap-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              {lang === 'ru'
                ? 'Точная группа автоморфизмов Aut(M_t) ⊆ S₄ (перебор 24 биекций)'
                : 'Exact Automorphism Group Aut(M_t) ⊆ S₄ (all 24 bijections)'}
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {lang === 'ru'
                ? 'Живые перестановки, сохраняющие открытые факты. Сигнатура: '
                : 'Live permutations preserving observed facts. Signature: '}
              <span className="font-mono text-cyan-300">{`{${activeSig.join(', ')}}`}</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {auts.map((perm, idx) => (
              <span
                key={idx}
                className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-950 border border-emerald-500/30 text-emerald-300"
              >
                {perm}
              </span>
            ))}
          </div>

          <div className="border-t border-slate-800 pt-2.5 space-y-1.5">
            <div className="text-[11px] text-slate-400 font-semibold">
              {lang === 'ru' ? 'Орбиты 1-типов:' : '1-type Orbits:'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {orbits.map((orb, idx) => (
                <span
                  key={idx}
                  className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                    orb.length === 1
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                      : 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200'
                  }`}
                >
                  {`{${orb.join(', ')}}`} {orb.length === 1 ? '∈ dcl(∅)' : ''}
                </span>
              ))}
            </div>
          </div>

          {/* Signature timeline */}
          <div className="border-t border-slate-800 pt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
            {sigHist.map((s) => (
              <div key={s.step} className="shrink-0 px-2 py-1 rounded border border-slate-800 bg-slate-950 text-[10px] font-mono">
                <div className="text-cyan-300 font-semibold">
                  Σ_{s.step} (t={s.tick})
                </div>
                <div className="text-slate-300">{s.event}</div>
                <div className="text-slate-500">|Aut|={s.autSize}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              {lang === 'ru'
                ? 'Библиотека аксиом (подбор по текущей сигнатуре Σ_t)'
                : 'Axiom Library (matched by active signature Σ_t)'}
            </h3>
            <span
              className={`text-[11px] font-mono px-2.5 py-0.5 rounded-full border ${
                verdict.kind === 'z4'
                  ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                  : verdict.kind === 'f4'
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              {verdict.label}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">{verdict.detail}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {hypotheses.map((h) => {
              const badge =
                h.status === 'accepted'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : h.status === 'refuted'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : h.status === 'testing'
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : h.status === 'locked'
                  ? 'bg-slate-900 text-slate-500 border-slate-800'
                  : 'bg-slate-800 text-slate-300 border-slate-700';
              return (
                <div
                  key={h.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    h.status === 'locked'
                      ? 'border-slate-800/70 bg-slate-950/30 opacity-65'
                      : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-cyan-200 font-semibold text-[11px]">{h.formula}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full border font-mono shrink-0 ${badge}`}>
                      {h.status === 'locked'
                        ? lang === 'ru'
                          ? `ждет ${h.requiredSig.join(',')}`
                          : `needs ${h.requiredSig.join(',')}`
                        : h.status}
                    </span>
                  </div>
                  <div className="text-slate-300 mt-0.5 text-[11px]">{lang === 'ru' ? h.descRu : h.descEn}</div>
                  {h.witness && (
                    <div className="text-[10px] font-mono text-emerald-300 mt-1">
                      {lang === 'ru' ? 'Свидетель:' : 'Witness:'} {h.witness}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {showLean && <LeanModal lang={lang} code={eng.generateLean4()} onClose={() => setShowLean(false)} />}
    </div>
  );
};
