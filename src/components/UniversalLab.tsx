import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Cpu,
  Eye,
  EyeOff,
  FastForward,
  HelpCircle,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  ScrollText,
  Sparkles,
  StepForward,
} from 'lucide-react';
import { Language } from '../engine/types';
import { ALL_CARTRIDGE_IDS, createCartridge } from '../engine/universal/cartridges';
import {
  CartridgeId,
  CartridgeVisualState,
  CollatzLawOption,
  KeplerPresetOption,
  PlaneLawOption,
  ZQWorldOption,
} from '../engine/universal/types';
import { UniversalAgent } from '../engine/universal/universalAgent';
import { HelpModal } from './HelpModal';
import { LeanModal } from './LeanModal';
import { MathFormula } from './MathFormula';
import { RegistryModal } from './RegistryModal';
import { RichTooltip } from './RichTooltip';
import { TheoryModal } from './TheoryModal';
import { ZoomPanFrame } from './ZoomPanFrame';

interface UniversalLabProps {
  lang: Language;
  setLang: (l: Language) => void;
}

const PLANE_LAWS: { id: PlaneLawOption; ru: string; en: string }[] = [
  { id: 'central_inversion', ru: 'Инверсия', en: 'Inversion' },
  { id: 'rotation_90', ru: 'Поворот 90°', en: 'Rot 90°' },
  { id: 'mirror_axis', ru: 'Отражение', en: 'Mirror' },
  { id: 'attractor_snap', ru: '2 аттрактора', en: '2 attractors' },
];

const COLLATZ_LAWS: CollatzLawOption[] = ['3n+1', '5n+1', '2n+1'];

const KEPLER_PRESETS: { id: KeplerPresetOption; ru: string; en: string }[] = [
  { id: 's2_sgra', ru: 'S2 · Sgr A*', en: 'S2 · Sgr A*' },
  { id: 'mars_brahe', ru: 'Марс (JPL)', en: 'Mars (JPL)' },
  { id: 'icarus_jpl', ru: 'Икар (JPL)', en: 'Icarus (JPL)' },
  { id: 'kepler_ellipse', ru: 'Эталон', en: 'Ref' },
  { id: 'ballistic_parabola', ru: 'Парабола', en: 'Parabola' },
  { id: 'custom', ru: 'Свои', en: 'Custom' },
];

function parseCustomPointsText(text: string): [number, number][] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const lines = cleaned.split(/[\n;]+/).map((s) => s.trim()).filter(Boolean);
  // Check if input is a single 1D sequence of numbers
  if (lines.length === 1 && !/[()]/.test(lines[0])) {
    const nums = lines[0]
      .split(/[,\s]+/)
      .map((s) => Number(s))
      .filter((v) => Number.isFinite(v));
    if (nums.length >= 3) {
      const pairs: [number, number][] = [];
      for (let i = 0; i < nums.length - 1; i++) pairs.push([nums[i], nums[i + 1]]);
      return pairs;
    }
  }
  const pts: [number, number][] = [];
  for (const line of lines) {
    const nums = line
      .replace(/[()[\]]/g, '')
      .split(/[,\s]+/)
      .map((s) => Number(s))
      .filter((v) => Number.isFinite(v));
    if (nums.length >= 2) pts.push([nums[0], nums[1]]);
  }
  return pts;
}

const AUTO_BATCH_STEPS = 100;

export const UniversalLab: React.FC<UniversalLabProps> = ({ lang, setLang }) => {
  const [cartridgeId, setCartridgeId] = useState<CartridgeId>('infinite_zq');
  const [autoRun, setAutoRun] = useState(false);
  const [godsEye, setGodsEye] = useState(false);
  const [showLean, setShowLean] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showTheory, setShowTheory] = useState(false);
  const [showRegistry, setShowRegistry] = useState(false);
  const [registryFocusAnchor, setRegistryFocusAnchor] = useState<string | null>(null);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [, setVersion] = useState(0);

  const agentRef = useRef<UniversalAgent>(new UniversalAgent(createCartridge('infinite_zq')));
  const autoTargetTickRef = useRef<number>(AUTO_BATCH_STEPS);
  const forceRender = useCallback(() => setVersion((v) => v + 1), []);

  const switchCartridge = useCallback(
    (id: CartridgeId) => {
      setAutoRun(false);
      autoTargetTickRef.current = AUTO_BATCH_STEPS;
      setCartridgeId(id);
      agentRef.current = new UniversalAgent(createCartridge(id));
      setHoveredNodeId(null);
      forceRender();
    },
    [forceRender]
  );

  const handleStep = useCallback(() => {
    agentRef.current.step(-1);
    forceRender();
  }, [forceRender]);

  const handleManualAction = useCallback(
    (actId: number) => {
      agentRef.current.step(actId);
      forceRender();
    },
    [forceRender]
  );

  const handleFast = useCallback(() => {
    agentRef.current.runSteps(15);
    forceRender();
  }, [forceRender]);

  const handleToggleAuto = useCallback(() => {
    if (autoRun) {
      setAutoRun(false);
      return;
    }
    autoTargetTickRef.current = agentRef.current.getSnapshot().tick + AUTO_BATCH_STEPS;
    setAutoRun(true);
  }, [autoRun]);

  const handleReset = useCallback(() => {
    setAutoRun(false);
    autoTargetTickRef.current = AUTO_BATCH_STEPS;
    agentRef.current.reset();
    forceRender();
  }, [forceRender]);

  useEffect(() => {
    if (!autoRun) return;
    if (agentRef.current.getSnapshot().tick >= autoTargetTickRef.current) {
      setAutoRun(false);
      return;
    }
    const id = setInterval(() => {
      if (agentRef.current.getSnapshot().tick >= autoTargetTickRef.current) {
        setAutoRun(false);
        return;
      }
      agentRef.current.step(-1);
      forceRender();
      if (agentRef.current.getSnapshot().tick >= autoTargetTickRef.current) {
        setAutoRun(false);
      }
    }, 120);
    return () => clearInterval(id);
  }, [autoRun, forceRender]);

  const agent = agentRef.current;
  const openRegistryAt = (anchorId?: string) => {
    setRegistryFocusAnchor(anchorId ?? null);
    setShowRegistry(true);
  };
  const cart = agent.getCartridge();
  const snap = agent.getSnapshot();
  const pca = snap.pca;
  const visualState: CartridgeVisualState = cart.getVisualState();
  const subOpt = cart.getSubOption?.();

  const handleChangeSubOption = (opt: string) => {
    cart.setSubOption?.(opt);
    agent.reset();
    forceRender();
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'confirmed_practice':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/45';
      case 'derived_lean':
        return 'bg-violet-500/20 text-violet-200 border-violet-400/45';
      case 'impossible_lean':
        return 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/45';
      case 'refuted':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/45';
      case 'testing':
        return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/45';
      default:
        return 'bg-slate-900 text-slate-500 border-slate-800';
    }
  };

  const foundOnData = (ax: { status: string; schema: { kind?: string; registryLawRu?: string; registryLawEn?: string } }) =>
    ax.status === 'confirmed_practice' && !(ax.schema.registryLawRu || ax.schema.registryLawEn);
  const isSchemeCard = (ax: { status: string; schema: { kind?: string; registryLawRu?: string; registryLawEn?: string } }) =>
    ax.status === 'confirmed_practice' && ax.schema.kind === 'mode2_synthesized' && !foundOnData(ax);

  const statusLabel = (status: string, dataFound = false, scheme = false) => {
    if (lang === 'ru') {
      if (dataFound) return 'найдено на данных';
      if (scheme) return 'схема режима II';
      if (status === 'confirmed_practice') return 'принято практикой';
      if (status === 'derived_lean') return 'теорема Lean 4';
      if (status === 'impossible_lean') return 'невозможно · Lean 4';
      if (status === 'refuted') return 'опровергнуто';
      if (status === 'testing') return 'тестируется';
      return 'ждет данных';
    }
    if (dataFound) return 'found in data';
    if (scheme) return 'mode II scheme';
    if (status === 'confirmed_practice') return 'confirmed';
    if (status === 'derived_lean') return 'Lean 4 theorem';
    if (status === 'impossible_lean') return 'impossible · Lean 4';
    if (status === 'refuted') return 'refuted';
    if (status === 'testing') return 'testing';
    return 'waiting';
  };

  const nodeById = new Map(snap.diagramNodes.map((n) => [n.id, n]));

  const hasSubOptions =
    cartridgeId === 'plane_inv' ||
    cartridgeId === 'collatz' ||
    cartridgeId === 'kepler_custom' ||
    cartridgeId === 'infinite_zq';

  const featuredHypothesis =
    snap.axioms.find((a) => a.status === 'testing') ??
    snap.axioms.find((a) => a.status === 'confirmed_practice') ??
    snap.axioms.find((a) => a.status === 'waiting_data') ??
    null;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#070b14] text-slate-100">
      {/* Clean 3-Row Header */}
      <header className="border-b border-slate-800 bg-[#0b1120] px-3 py-1.5 flex flex-col gap-1.5 shrink-0">
        {/* Row 1: Title + Encyclopedia + About + God's Eye + Language */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center font-mono font-bold text-xs text-white shadow shadow-cyan-500/20">
              Σ
            </div>
            <div className="leading-tight">
              <div className="text-xs font-semibold text-slate-100 flex items-center gap-2">
                {lang === 'ru' ? 'Теоретико-модельный агент' : 'Model-Theoretic Agent'}
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
                  t={snap.tick}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 hidden xl:block">
                {lang === 'ru'
                  ? 'Слепое открытие сигнатуры · дедуктивный фильтр Lean 4'
                  : 'Blind Signature Discovery · Lean 4 Deductive Filter'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => openRegistryAt()}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600/20 hover:bg-amber-600/30 border border-amber-400/45 text-amber-200 text-[11px]"
            >
              <BookOpen className="w-3.5 h-3.5" />
              {lang === 'ru' ? 'Справочник теорий' : 'Theory Encyclopedia'}
            </button>
            <button
              onClick={() => setShowHelp(true)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/45 text-indigo-200 text-[11px]"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              {lang === 'ru' ? 'О программе' : 'About'}
            </button>
            <RichTooltip
              title={lang === 'ru' ? 'Режим «Глаз Бога»' : "God's Eye Mode"}
              body={
                lang === 'ru'
                  ? 'Режим проверки для наблюдателя: подсвечивает истинные имена команд, элементов и законов скрытого мира. Сам слепой агент этих подсказок не видит.'
                  : 'Observer inspection mode: reveals true command names, elements, and hidden world laws. The blind agent never receives these hints.'
              }
            >
              <button
                onClick={() => setGodsEye((g) => !g)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] transition ${
                  godsEye
                    ? 'bg-violet-600/30 border-violet-400 text-violet-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {godsEye ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                {lang === 'ru' ? 'Глаз Бога' : "God's Eye"}
              </button>
            </RichTooltip>
            <button
              onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}
              className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 font-mono text-[11px] text-slate-200"
            >
              {lang.toUpperCase()}
            </button>
          </div>
        </div>

        {/* Row 2: World Selector */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-1.5">
          <RichTooltip
            title={lang === 'ru' ? 'Тестируемый мир' : 'Test World'}
            body={
              lang === 'ru'
                ? 'Сет предикатов на помеченных объектах (скрытая реляционная структура, наблюдаемая через датчик).'
                : 'A set of predicates on labeled objects (hidden relational structure observed through the detector).'
            }
          >
            <span className="text-[11px] font-semibold text-cyan-300 underline decoration-dotted decoration-cyan-500/60 cursor-help mr-0.5">
              {lang === 'ru' ? 'Мир:' : 'World:'}
            </span>
          </RichTooltip>
          <div className="flex flex-wrap items-center gap-1">
            {ALL_CARTRIDGE_IDS.map((id) => {
              const c = createCartridge(id);
              return (
                <button
                  key={id}
                  onClick={() => switchCartridge(id)}
                  className={`px-2 py-0.5 rounded-md border text-[11px] transition ${
                    cartridgeId === id
                      ? 'bg-cyan-600/25 border-cyan-400 text-cyan-200 font-semibold'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lang === 'ru' ? c.titleRu : c.titleEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3: World Variant Selector (shown when active world has sub-options) */}
        {hasSubOptions && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800/60 pt-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mr-0.5">
              {lang === 'ru' ? 'Подвид:' : 'Variant:'}
            </span>
            {cartridgeId === 'plane_inv' && (
              <div className="flex flex-wrap gap-1">
                {PLANE_LAWS.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => handleChangeSubOption(l.id)}
                    className={`px-2 py-0.5 rounded text-[10px] border transition ${
                      subOpt === l.id
                        ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200 font-semibold'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lang === 'ru' ? l.ru : l.en}
                  </button>
                ))}
              </div>
            )}
            {cartridgeId === 'collatz' && (
              <div className="flex flex-wrap gap-1">
                {COLLATZ_LAWS.map((m) => (
                  <button
                    key={m}
                    onClick={() => handleChangeSubOption(m)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono border transition ${
                      subOpt === m
                        ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200 font-bold'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
            {cartridgeId === 'kepler_custom' && (
              <div className="flex flex-wrap gap-1">
                {KEPLER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      if (p.id === 'custom') {
                        setCustomDraft(cart.getCustomPointsText?.() ?? '');
                        setShowCustomInput(true);
                      } else {
                        handleChangeSubOption(p.id);
                      }
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] border transition ${
                      subOpt === p.id
                        ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200 font-semibold'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lang === 'ru' ? p.ru : p.en}
                  </button>
                ))}
              </div>
            )}
            {cartridgeId === 'infinite_zq' && (
              <div className="flex flex-wrap gap-1">
                {(['Z', 'Q', 'Z_mixed'] as ZQWorldOption[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => handleChangeSubOption(m)}
                    className={`px-2.5 py-0.5 rounded text-[10px] font-mono border transition ${
                      subOpt === m
                        ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200 font-bold'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m === 'Z_mixed'
                      ? lang === 'ru'
                        ? 'Смешанный R (Режим II)'
                        : 'Mixed R (Mode II)'
                      : m}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </header>

      {/* FULLSCREEN WORKSPACE: Left (PHYSICS) | Center (MATHEMATICS) | Right Sidebar (RECOGNIZED THEORY + LOG) */}
      <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
        {/* ================= LEFT PANEL: PHYSICS (Controls + External World + Detector & Sensor Log) ================= */}
        <section className="lg:col-span-4 min-h-0 flex flex-col border-r border-slate-800/90 bg-[#090e1a] p-2.5 gap-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              {lang === 'ru' ? 'ФИЗИКА' : 'PHYSICS'}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={handleStep}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-[10px]"
              >
                <StepForward className="w-3 h-3" />
                {lang === 'ru' ? 'Шаг' : 'Step'}
              </button>
              <button
                onClick={handleFast}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-indigo-200 text-[10px]"
                title={lang === 'ru' ? 'Выполнить 15 шагов' : 'Run 15 steps'}
              >
                <FastForward className="w-3 h-3" />
                +15
              </button>
              <button
                onClick={handleToggleAuto}
                title={
                  autoRun
                    ? lang === 'ru'
                      ? 'Поставить на паузу'
                      : 'Pause auto-run'
                    : lang === 'ru'
                    ? `Запустить еще ${AUTO_BATCH_STEPS} шагов (до t=${snap.tick + AUTO_BATCH_STEPS})`
                    : `Run next ${AUTO_BATCH_STEPS} steps (to t=${snap.tick + AUTO_BATCH_STEPS})`
                }
                className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-medium transition ${
                  autoRun
                    ? 'bg-rose-600/80 border-rose-500 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
              >
                {autoRun ? (
                  <Pause className="w-3 h-3" />
                ) : (
                  <Play className="w-3 h-3 text-emerald-400" />
                )}
                {autoRun ? (lang === 'ru' ? 'Пауза' : 'Pause') : lang === 'ru' ? 'Авто' : 'Auto'}
              </button>
              <button
                onClick={handleReset}
                className="p-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
                title={lang === 'ru' ? 'Сброс' : 'Reset'}
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* UPPER LEFT: Zoomable Physical World Frame (Google-Maps wheel zoom + drag!) */}
          <div className="flex-[1.15] min-h-[210px] flex flex-col gap-1.5">
            <ZoomPanFrame
              className="flex-1 min-h-0"
              hint={lang === 'ru' ? 'Колесо мыши: зум · ЛКМ: сдвиг' : 'Wheel: zoom · Drag: pan'}
            >
              {visualState.kind === 'projective' && (() => {
                const [qa, qb, qc, qd] = visualState.quad;
                const ptById = (id: number) => visualState.points[id];
                const pa = ptById(qa);
                const pb = ptById(qb);
                const pc = ptById(qc);
                const pd = ptById(qd);
                return (
                  <svg viewBox="0 0 360 220" className="w-full h-full">
                    <text x="10" y="15" fontSize="8.8" fill="#94a3b8" fontFamily="monospace">
                      {godsEye
                        ? `ℂℙ¹: (a,b;c,d) = −1 · ${visualState.v4OrbitLabels[0]} · шум=${visualState.noiseBit}`
                        : lang === 'ru'
                        ? `ℂℙ¹ (16 точек) · H(a,b,c)=d · бит#16=${visualState.noiseBit}`
                        : `ℂℙ¹ (16 pts) · H(a,b,c)=d · bit#16=${visualState.noiseBit}`}
                    </text>
                    {/* Coordinate axes & unit circle of the Riemann sphere projection */}
                    <line x1="65" y1="114" x2="280" y2="114" stroke="#334155" strokeWidth="1" />
                    <line x1="172" y1="24" x2="172" y2="204" stroke="#334155" strokeWidth="1" />
                    <circle cx="172" cy="114" r="38" fill="none" stroke="#334155" strokeDasharray="3 3" strokeWidth="1" />
                    <text x="275" y="110" fontSize="7.5" fill="#64748b" fontFamily="monospace">Re</text>
                    <text x="176" y="30" fontSize="7.5" fill="#64748b" fontFamily="monospace">Im</text>
                    {/* Dashed box for the point at infinity ∞ */}
                    <rect x="294" y="18" width="52" height="28" rx="6" fill="#0f172a" stroke="#475569" strokeDasharray="3 2" strokeWidth="1" />
                    <text x="320" y="54" textAnchor="middle" fontSize="7" fill="#64748b" fontFamily="monospace">
                      {lang === 'ru' ? 'полюс ∞' : 'pole ∞'}
                    </text>
                    {/* Harmonic conjugate chords: {a,b} in cyan, {c,d} in amber */}
                    {pa && pb && snap.tick > 0 && (
                      <line x1={pa.sx} y1={pa.sy} x2={pb.sx} y2={pb.sy} stroke="#22d3ee" strokeWidth="2.1" strokeOpacity="0.9" />
                    )}
                    {pc && pd && snap.tick > 0 && (
                      <line x1={pc.sx} y1={pc.sy} x2={pd.sx} y2={pd.sy} stroke="#f59e0b" strokeWidth="2.1" strokeDasharray="4 2" strokeOpacity="0.9" />
                    )}
                    {/* 16 points of CP^1 */}
                    {visualState.points.map((pt) => {
                      const isAB = snap.tick > 0 && (pt.idx === qa || pt.idx === qb);
                      const isCD = snap.tick > 0 && (pt.idx === qc || pt.idx === qd);
                      const r = isAB || isCD ? 6.5 : 3.2;
                      const fill = isAB ? '#0891b2' : isCD ? '#d97706' : '#0f172a';
                      const stroke = isAB ? '#67e8f9' : isCD ? '#fde68a' : '#64748b';
                      return (
                        <g key={pt.idx}>
                          <circle cx={pt.sx} cy={pt.sy} r={r} fill={fill} stroke={stroke} strokeWidth={isAB || isCD ? 1.8 : 1} />
                          {(godsEye || isAB || isCD || pt.isInf) && (
                            <text
                              x={pt.sx}
                              y={pt.isInf ? pt.sy + 3 : pt.sy - 8}
                              textAnchor="middle"
                              fontSize={pt.isInf ? '9' : '7'}
                              fontFamily="monospace"
                              fill={isAB ? '#a5f3fc' : isCD ? '#fef3c7' : '#cbd5e1'}
                              fontWeight={isAB || isCD ? 'bold' : 'normal'}
                            >
                              {godsEye || pt.isInf ? pt.label : `#${pt.idx + 1}`}
                            </text>
                          )}
                        </g>
                      );
                    })}
                    {/* V_4 Klein group orbit footer */}
                    {godsEye && snap.tick > 0 && (
                      <text x="180" y="213" textAnchor="middle" fontSize="7.4" fontFamily="monospace" fill="#fde68a">
                        {`V₄: ${visualState.v4OrbitLabels.join(' = ')} = −1`}
                      </text>
                    )}
                    {!godsEye && (
                      <text x="180" y="213" textAnchor="middle" fontSize="7.5" fontFamily="monospace" fill="#64748b">
                        {lang === 'ru'
                          ? '4 слота × 4 бита + 1 шумовой бит поляризации (Режим II)'
                          : '4 slots × 4 bits + 1 polarization noise bit (Mode II)'}
                      </text>
                    )}
                  </svg>
                );
              })()}

              {visualState.kind === 'plane' && (
                <svg
                  viewBox="0 0 360 220"
                  className={`w-full h-full ${cartridgeId === 'kepler_custom' ? 'cursor-crosshair' : ''}`}
                  onClick={(e) => {
                    if (cartridgeId !== 'kepler_custom' || !cart.appendCustomPoint) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const sx = ((e.clientX - rect.left) / rect.width) * 360;
                    const sy = ((e.clientY - rect.top) / rect.height) * 220;
                    const px = Math.max(-0.98, Math.min(0.98, (sx - 180) / 150));
                    const py = Math.max(-0.98, Math.min(0.98, (110 - sy) / 92));
                    cart.appendCustomPoint([Number(px.toFixed(3)), Number(py.toFixed(3))]);
                    agent.step(-1);
                    forceRender();
                  }}
                >
                  <defs>
                    <marker id="arrPlane" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                      <path d="M0,0 L6,3 L0,6 Z" fill="#22d3ee" />
                    </marker>
                  </defs>
                  <rect x="30" y="18" width="300" height="184" fill="#0b1220" stroke="#334155" strokeWidth="1.2" rx="2" />
                  {/* 5x5 binary CCD matrix overlay */}
                  {visualState.ccdGrid && (() => {
                    const sz = visualState.ccdGrid.size;
                    const cw = 300 / sz;
                    const ch = 184 / sz;
                    const [ic, ir] = visualState.ccdGrid.inCell;
                    const [oc, or] = visualState.ccdGrid.outCell;
                    return (
                      <g>
                        {snap.tick > 0 && (
                          <>
                            <rect
                              x={30 + ic * cw}
                              y={202 - (ir + 1) * ch}
                              width={cw}
                              height={ch}
                              fill="#3b82f6"
                              fillOpacity="0.22"
                              stroke="#60a5fa"
                              strokeOpacity="0.7"
                              strokeWidth="1"
                            />
                            <rect
                              x={30 + oc * cw}
                              y={202 - (or + 1) * ch}
                              width={cw}
                              height={ch}
                              fill="#22d3ee"
                              fillOpacity="0.18"
                              stroke="#22d3ee"
                              strokeOpacity="0.7"
                              strokeWidth="1"
                            />
                          </>
                        )}
                        {Array.from({ length: sz - 1 }, (_, i) => i + 1).map((k) => (
                          <React.Fragment key={k}>
                            <line
                              x1={30 + k * cw}
                              y1="18"
                              x2={30 + k * cw}
                              y2="202"
                              stroke="#334155"
                              strokeOpacity="0.55"
                              strokeDasharray="3 3"
                              strokeWidth="0.8"
                            />
                            <line
                              x1="30"
                              y1={18 + k * ch}
                              x2="330"
                              y2={18 + k * ch}
                              stroke="#334155"
                              strokeOpacity="0.55"
                              strokeDasharray="3 3"
                              strokeWidth="0.8"
                            />
                          </React.Fragment>
                        ))}
                      </g>
                    );
                  })()}
                  <line x1="180" y1="18" x2="180" y2="202" stroke="#475569" strokeWidth="1" />
                  <line x1="30" y1="110" x2="330" y2="110" stroke="#475569" strokeWidth="1" />
                  {visualState.history.map((h, i, arr) => {
                    const last = i === arr.length - 1;
                    return (
                      <g key={i} opacity={last ? 1 : 0.25}>
                        <line
                          x1={180 + h.ix * 150}
                          y1={110 - h.iy * 92}
                          x2={180 + h.ox * 150}
                          y2={110 - h.oy * 92}
                          stroke="#22d3ee"
                          strokeWidth={last ? 2.2 : 1}
                          markerEnd={last ? 'url(#arrPlane)' : undefined}
                        />
                        <circle cx={180 + h.ix * 150} cy={110 - h.iy * 92} r={last ? 4.5 : 2} fill="#3b82f6" />
                        <circle cx={180 + h.ox * 150} cy={110 - h.oy * 92} r={last ? 4.5 : 2} fill="#22d3ee" />
                      </g>
                    );
                  })}
                  {/* True hidden Sun focus (shown ONLY in God's Eye) */}
                  {godsEye && visualState.trueFocus && (
                    <g>
                      <circle
                        cx={180 + visualState.trueFocus.x * 150}
                        cy={110 - visualState.trueFocus.y * 92}
                        r={7}
                        fill="none"
                        stroke="#facc15"
                        strokeDasharray="2 2"
                        strokeWidth="1.4"
                      />
                    </g>
                  )}
                  {/* Agent's discovered focus c_focus from Kepler's 2nd law */}
                  {(() => {
                    const df = agent.getDiscoveredFocus();
                    if (!df || cartridgeId !== 'kepler_custom') return null;
                    const sp = visualState.coordSpan || 1;
                    const sx = 180 + (df.x / sp) * 150;
                    const sy = 110 - (df.y / sp) * 92;
                    return (
                      <g>
                        <circle
                          cx={sx}
                          cy={sy}
                          r={4.5}
                          fill="#f59e0b"
                          stroke="#fef3c7"
                          strokeWidth="1.2"
                        />
                        <text
                          x={sx + 7}
                          y={sy + 3}
                          fontSize="8"
                          fontFamily="monospace"
                          fill="#fde68a"
                        >
                          c_focus
                        </text>
                      </g>
                    );
                  })()}
                </svg>
              )}

              {visualState.kind === 'algebra' && (
                <svg viewBox="0 0 360 220" className="w-full h-full">
                  <text x="10" y="16" fontSize="9" fill="#94a3b8" fontFamily="monospace">
                    {godsEye ? `${visualState.title} · ${visualState.lastFormulaTrue}` : `${lang === 'ru' ? 'Скрытый носитель' : 'Hidden carrier'} (${cart.getTrueDomainHint()})`}
                  </text>
                  {(() => {
                    const nA = visualState.nodes[visualState.lastA];
                    const nOut = visualState.nodes[visualState.lastOut];
                    return nA && nOut && snap.tick > 0 ? (
                      <line
                        x1={nA.x}
                        y1={nA.y}
                        x2={nOut.x}
                        y2={nOut.y}
                        stroke="#22d3ee"
                        strokeWidth="1.6"
                        strokeDasharray="3 2"
                      />
                    ) : null;
                  })()}
                  {visualState.nodes.map((n) => {
                    const dense = visualState.nodes.length > 20;
                    const r = n.isActiveOut ? (dense ? 4.2 : 12) : n.isActiveIn ? (dense ? 3.8 : 11) : dense ? 2.5 : 10;
                    return (
                      <g key={n.idx}>
                        <circle
                          cx={n.x}
                          cy={n.y}
                          r={r}
                          fill={n.isActiveOut ? '#059669' : n.isActiveIn ? '#2563eb' : '#0f172a'}
                          stroke={n.isActiveOut ? '#34d399' : n.isActiveIn ? '#60a5fa' : '#475569'}
                          strokeWidth={dense ? 0.8 : 1.4}
                        />
                        {(!dense || n.isActiveIn || n.isActiveOut || godsEye) && (
                          <text
                            x={n.x}
                            y={n.y + (dense ? -4 : 3)}
                            textAnchor="middle"
                            fontSize={dense ? '5.5' : '8'}
                            fontFamily="monospace"
                            fill="#e2e8f0"
                          >
                            {godsEye ? n.trueLabel : `#${n.idx + 1}`}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              )}

              {visualState.kind === 'tetrahedron' && (() => {
                // 3D-projected regular tetrahedron vertex corners (top, front-left, front-right, back)
                const corners: { x: number; y: number }[] = [
                  { x: 180, y: 38 },
                  { x: 98, y: 162 },
                  { x: 262, y: 162 },
                  { x: 180, y: 112 },
                ];
                const vColors = ['#f43f5e', '#38bdf8', '#34d399', '#fbbf24'];
                const edges: [number, number, boolean][] = [
                  [0, 1, false],
                  [0, 2, false],
                  [1, 2, false],
                  [0, 3, true],
                  [1, 3, true],
                  [2, 3, true],
                ];
                return (
                  <svg viewBox="0 0 360 220" className="w-full h-full">
                    <text x="10" y="16" fontSize="9" fill="#94a3b8" fontFamily="monospace">
                      {godsEye
                        ? `A₄ (|G|=12) · ${visualState.cycleA} ∘ ${visualState.cycleB} = ${visualState.cycleOut}`
                        : lang === 'ru'
                        ? `Тетраэдр · 4 вершины (8 бит: ${visualState.rawBitsOut})`
                        : `Tetrahedron · 4 vertices (8 bits: ${visualState.rawBitsOut})`}
                    </text>

                    {/* Subtle rotation arc */}
                    <path
                      d="M 142 52 A 42 18 0 0 1 218 52"
                      fill="none"
                      stroke="#22d3ee"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                      opacity="0.7"
                    />
                    <polygon points="218,52 211,48 214,56" fill="#22d3ee" opacity="0.75" />

                    {/* Edges */}
                    {edges.map(([i, j, back]) => (
                      <line
                        key={`${i}-${j}`}
                        x1={corners[i].x}
                        y1={corners[i].y}
                        x2={corners[j].x}
                        y2={corners[j].y}
                        stroke={back ? '#475569' : '#38bdf8'}
                        strokeWidth={back ? 1.2 : 1.9}
                        strokeDasharray={back ? '4 3' : undefined}
                        opacity={back ? 0.65 : 0.9}
                      />
                    ))}

                    {/* Vertices carrying current permutation labels permOut[slot] + 1 */}
                    {corners.map((pt, slot) => {
                      const labelIdx = visualState.permOut[slot];
                      const col = vColors[labelIdx];
                      return (
                        <g key={slot}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={14}
                            fill="#0f172a"
                            stroke={col}
                            strokeWidth="2.4"
                          />
                          <text
                            x={pt.x}
                            y={pt.y + 4}
                            textAnchor="middle"
                            fontSize="12"
                            fontWeight="bold"
                            fontFamily="monospace"
                            fill={col}
                          >
                            {labelIdx + 1}
                          </text>
                        </g>
                      );
                    })}

                    {/* Footer composition state */}
                    <text
                      x="180"
                      y="200"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontFamily="monospace"
                      fill="#cbd5e1"
                    >
                      {`[${visualState.permA.map((x) => x + 1).join('')}] ∘ [${visualState.permB.map((x) => x + 1).join('')}] → [${visualState.permOut.map((x) => x + 1).join('')}]`}
                      {godsEye ? ` · ord=${visualState.orderOut}` : ''}
                    </text>
                    <text
                      x="180"
                      y="213"
                      textAnchor="middle"
                      fontSize="8"
                      fontFamily="monospace"
                      fill="#64748b"
                    >
                      {lang === 'ru'
                        ? 'ПЗС видит все 4 метки целиком (без потери деталей)'
                        : 'CCD observes all 4 vertex labels completely (lossless)'}
                    </text>
                  </svg>
                );
              })()}
            </ZoomPanFrame>

            {/* Universal Command Registry (or Passive Telescope Buffer Notice) */}
            {snap.isPassive ? (
              <div className="rounded-lg border border-indigo-500/35 bg-indigo-950/25 px-2 py-1.5 flex items-center justify-between gap-2 text-[10px] font-mono shrink-0">
                <span className="text-indigo-200 font-semibold">
                  {lang === 'ru'
                    ? 'Пассивный режим телескопа (приводов нет)'
                    : 'Passive telescope mode (no actuators)'}
                </span>
                <span className="text-cyan-300 shrink-0">
                  {lang === 'ru'
                    ? `Буфер ПЗС 10×10 (${pca.rawDim} пикс.)`
                    : `CCD 10×10 buffer (${pca.rawDim} px)`}
                </span>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-800/90 bg-slate-950/70 p-1.5 flex flex-col gap-1 shrink-0">
                <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 px-0.5">
                  <span className="uppercase tracking-wider text-indigo-300 font-semibold">
                    {lang === 'ru' ? 'Реестр команд (утраченная документация)' : 'Command registry (lost manual)'}
                  </span>
                  {visualState.kind === 'projective' && (
                    <span className="text-slate-500">
                      {lang === 'ru' ? 'Шум bit#16:' : 'Noise bit#16:'} {visualState.noiseBit}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {snap.commandRegistry.map((cmd) => {
                    const isBinaryOp = cart.actionCount === 2;
                    const prefix = isBinaryOp ? `OP_${cmd.id}` : `CMD_${cmd.id}`;
                    const recText = lang === 'ru' ? cmd.reconstructedRu : cmd.reconstructedEn;
                    const trueText = lang === 'ru' ? cmd.trueLabelRu : cmd.trueLabelEn;
                    return (
                      <RichTooltip
                        key={cmd.id}
                        title={`${prefix} [${cmd.codeBits}] · ${cmd.uses}×`}
                        formula={godsEye ? `${lang === 'ru' ? 'Мануал' : 'Manual'}: ${trueText}` : undefined}
                        body={
                          lang === 'ru'
                            ? `Гипотеза агента: ${recText}.\nНажмите, чтобы вручную подать команду u_t = ${cmd.codeBits} в мир.`
                            : `Agent hypothesis: ${recText}.\nClick to manually send u_t = ${cmd.codeBits} to the world.`
                        }
                      >
                        <button
                          onClick={() => handleManualAction(cmd.id)}
                          className={`px-1.5 py-0.5 rounded border text-[9px] font-mono flex items-center gap-1 transition ${
                            cmd.isLastUsed
                              ? 'bg-cyan-600/25 border-cyan-400 text-cyan-100'
                              : 'bg-slate-900 hover:bg-slate-800 border-slate-700/90 text-slate-300'
                          }`}
                        >
                          <span className="font-semibold text-blue-300">{prefix}</span>
                          <span className="text-slate-500">[{cmd.codeBits}]</span>
                          <span className="max-w-[92px] truncate text-emerald-300/90">
                            {godsEye ? trueText : recText}
                          </span>
                        </button>
                      </RichTooltip>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Vertical Flow Arrow: World -> Detector */}
          <div className="flex items-center justify-center shrink-0">
            <RichTooltip
              title={lang === 'ru' ? 'Поток: Реальность → Датчик' : 'Flow: Reality → Detector'}
              body={
                snap.isPassive && snap.detectorGrid
                  ? lang === 'ru'
                    ? `Непрерывное световое пятно (PSF) из континуальной плоскости ℝ² попадает прямо на матрицу детектора ПЗС ${snap.detectorGrid.size}×${snap.detectorGrid.size} (${pca.rawDim} пикс.) без дополнительного сжатия в 10 бит.`
                    : `Continuous PSF spot from ℝ² falls directly onto the ${snap.detectorGrid.size}×${snap.detectorGrid.size} CCD detector (${pca.rawDim} px) without 10-bit re-compression.`
                  : lang === 'ru'
                  ? `Физическая реакция мира огрубляется бинарным датчиком (ПЗС-матрицей или битовым окном) в вектор w_t ∈ {0,1}^${pca.rawDim}.`
                  : `Physical world response is coarsened by a binary detector (CCD matrix or bit window) into w_t ∈ {0,1}^${pca.rawDim}.`
              }
            >
              <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-950/50 border border-indigo-500/40 text-[10px] font-mono text-indigo-300 cursor-help">
                <ArrowDown className="w-3 h-3" />
                <span>
                  {snap.isPassive && snap.detectorGrid
                    ? lang === 'ru'
                      ? `Световой поток ℝ² → ПЗС ${snap.detectorGrid.size}×${snap.detectorGrid.size} (${pca.rawDim} пикс.)`
                      : `Sky light ℝ² → CCD ${snap.detectorGrid.size}×${snap.detectorGrid.size} (${pca.rawDim} px)`
                    : lang === 'ru'
                    ? `Отклик мира на датчик (w_t ∈ {0,1}^${pca.rawDim})`
                    : `World response to detector (w_t ∈ {0,1}^${pca.rawDim})`}
                </span>
              </div>
            </RichTooltip>
          </div>

          {/* LOWER LEFT: Direct G×G CCD Detector (for passive telescope) OR PCA 10-bit (for other worlds) */}
          <div className="flex-1 min-h-0 rounded-xl border border-slate-800 bg-[#0f1624] p-2.5 flex flex-col gap-2 overflow-hidden">
            {snap.isPassive && snap.detectorGrid ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-1 shrink-0">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5" />
                    {lang === 'ru'
                      ? `Детектор: ПЗС ${snap.detectorGrid.size}×${snap.detectorGrid.size} (${pca.rawDim} пикс.)`
                      : `Detector: CCD ${snap.detectorGrid.size}×${snap.detectorGrid.size} (${pca.rawDim} px)`}
                  </span>
                  <div className="flex items-center gap-1">
                    {([3, 5, 10] as const).map((sz) => (
                      <button
                        key={sz}
                        onClick={() => {
                          cart.setDetectorGridSize?.(sz);
                          agent.reset();
                          forceRender();
                        }}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition ${
                          snap.detectorGrid?.size === sz
                            ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200 font-bold'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {sz * sz} {lang === 'ru' ? 'пикс.' : 'px'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div
                    className="grid gap-[1px] bg-slate-800 border border-slate-700 rounded p-0.5 shrink-0"
                    style={{
                      width: 86,
                      height: 86,
                      gridTemplateColumns: `repeat(${snap.detectorGrid.size}, minmax(0, 1fr))`,
                      gridTemplateRows: `repeat(${snap.detectorGrid.size}, minmax(0, 1fr))`,
                    }}
                  >
                    {Array.from({ length: snap.detectorGrid.size }, (_, rInv) => {
                      const G = snap.detectorGrid!.size;
                      const row = G - 1 - rInv;
                      return Array.from({ length: G }, (_, col) => {
                        const val = snap.detectorGrid!.frame[row * G + col] ?? 0;
                        const alpha = Math.max(0.04, Math.min(1, val * 1.15));
                        return (
                          <div
                            key={`${row}-${col}`}
                            title={`px[${col},${row}] = ${val.toFixed(3)}`}
                            style={{
                              backgroundColor:
                                val > 0.01
                                  ? `rgba(56, 189, 248, ${alpha.toFixed(2)})`
                                  : '#0a101d',
                            }}
                          />
                        );
                      });
                    })}
                  </div>
                  <div className="text-[10px] font-mono space-y-1 text-slate-300 min-w-0">
                    <div className="text-cyan-300 font-semibold">
                      {lang === 'ru' ? 'Без сжатия в 10 бит!' : 'Direct readout (no 10-bit squeeze)'}
                    </div>
                    <div>
                      {lang === 'ru' ? 'Центроид (x̂, ŷ):' : 'Centroid (x̂, ŷ):'}{' '}
                      <span className="text-emerald-300 font-bold">
                        ({snap.detectorGrid.centroid[0].toFixed(3)}, {snap.detectorGrid.centroid[1].toFixed(3)})
                      </span>
                    </div>
                    <div className="text-[9px] text-slate-400 leading-snug">
                      {lang === 'ru'
                        ? '16-битный отсчет пикселей (PSF). При 9 пикс. (3×3) геометрия грубая; на 100 пикс. (10×10) открываются законы Кеплера.'
                        : '16-bit ADU pixel intensities (PSF). Coarse 9 px hides Kepler laws; 100 px (10×10) resolves them cleanly.'}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <RichTooltip
                    title={lang === 'ru' ? 'Единый дискретный датчик w_t' : 'Single Discrete Detector w_t'}
                    body={
                      lang === 'ru'
                        ? 'Единственный датчик системы: напрямую кодирует наблюдаемое состояние мира в битовый кадр w_t ∈ {0,1}^D без повторного сжатия.'
                        : 'The single detector of the system: directly encodes the observed world state into a binary frame w_t ∈ {0,1}^D with no secondary compression.'
                    }
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5 cursor-help">
                      <Cpu className="w-3.5 h-3.5" />
                      {lang === 'ru' ? `Датчик (кадр w_t · ${pca.rawDim} бит)` : `Detector (frame w_t · ${pca.rawDim} bits)`}
                    </span>
                  </RichTooltip>
                  {snap.droppedFeatures.length > 0 && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-500/40 text-amber-200">
                      {lang === 'ru' ? `редукт: ${snap.droppedFeatures.join(', ')}` : `reduct: ${snap.droppedFeatures.join(', ')}`}
                    </span>
                  )}
                </div>

                {/* Last physical action executed in world terms */}
                {snap.sensorLog.length > 0 && (
                  <div className="rounded-md border border-slate-800/90 bg-slate-950/75 px-2 py-1 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono shrink-0">
                    <span className="text-slate-400">
                      {lang === 'ru' ? 'Действие:' : 'Action:'}{' '}
                      <span className="text-cyan-200 font-semibold">
                        {lang === 'ru'
                          ? snap.sensorLog[0].actionLabelRu ?? '—'
                          : snap.sensorLog[0].actionLabelEn ?? '—'}
                      </span>
                    </span>
                    {godsEye && snap.sensorLog[0].godsEyeLabel && (
                      <span className="text-violet-300 truncate max-w-[200px]">
                        {snap.sensorLog[0].godsEyeLabel}
                      </span>
                    )}
                  </div>
                )}

                {/* Direct D-bit detector readout (single sensor, no PCA squeeze) */}
                <div className="flex flex-wrap gap-0.5 shrink-0">
                  {snap.lastRawBits.length === 0 ? (
                    <span className="text-[10px] font-mono text-slate-500 italic">
                      {lang === 'ru' ? 'Ожидается первый кадр датчика…' : 'Waiting for first detector frame…'}
                    </span>
                  ) : (
                    snap.lastRawBits.map((b, i) => {
                      const dropped = snap.droppedFeatures.includes(`bit#${i}`);
                      return (
                        <span
                          key={i}
                          title={
                            dropped
                              ? lang === 'ru'
                                ? `bit#${i} = ${b} (отброшен редуктом как шумовой)`
                                : `bit#${i} = ${b} (dropped as noise by reduct)`
                              : `bit#${i} = ${b}`
                          }
                          className={`w-4 h-4 rounded border font-mono text-[9px] flex items-center justify-center ${
                            dropped
                              ? 'bg-amber-950/50 border-amber-500/40 text-amber-300 line-through'
                              : b === 1
                              ? 'bg-cyan-500/25 border-cyan-400/70 text-cyan-200 font-bold'
                              : 'bg-slate-950 border-slate-800 text-slate-600'
                          }`}
                        >
                          {b}
                        </span>
                      );
                    })
                  )}
                </div>
              </>
            )}

            {/* Sensor Log */}
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="text-[10px] font-mono text-slate-400 mb-1 shrink-0">
                {snap.isPassive
                  ? lang === 'ru'
                    ? 'Лог кадров ПЗС (эпоха → центроид):'
                    : 'CCD frame log (epoch → centroid):'
                  : lang === 'ru'
                  ? 'Лог датчика (такт · команда · действие · w_t):'
                  : 'Sensor log (tick · cmd · action · w_t):'}
              </div>
              <div className="flex-1 overflow-y-auto space-y-1 pr-1 font-mono text-[10px]">
                {snap.sensorLog.length === 0 ? (
                  <div className="text-slate-500 italic">
                    {lang === 'ru' ? 'Нажмите «Шаг», чтобы увидеть сигнал на датчике.' : 'Click "Step" to observe sensor signal.'}
                  </div>
                ) : (
                  snap.sensorLog.map((s) => (
                    <RichTooltip
                      key={s.tick}
                      className="w-full"
                      width={360}
                      title={
                        lang === 'ru'
                          ? `Такт #${s.tick}: ${s.actionLabelRu ?? 'отклик датчика'}`
                          : `Tick #${s.tick}: ${s.actionLabelEn ?? 'sensor readout'}`
                      }
                      formula={`u_t = ${s.motorBits}  →  w_t (${s.rawDim} бит)`}
                      body={
                        lang === 'ru'
                          ? `• Действие в мире: ${s.actionLabelRu ?? '—'}\n• Полный кадр w_t ∈ {0,1}^${s.rawDim}:\n  ${s.rawFull}${
                              godsEye && s.godsEyeLabel ? `\n• Глаз Бога: ${s.godsEyeLabel}` : ''
                            }`
                          : `• Physical action: ${s.actionLabelEn ?? '—'}\n• Full frame w_t ∈ {0,1}^${s.rawDim}:\n  ${s.rawFull}${
                              godsEye && s.godsEyeLabel ? `\n• God's Eye: ${s.godsEyeLabel}` : ''
                            }`
                      }
                    >
                      <div className="w-full rounded border border-slate-800/80 hover:border-cyan-500/40 transition-colors bg-slate-950/60 px-2 py-1 flex items-center justify-between gap-2 cursor-help">
                        <span className="text-slate-500 shrink-0">#{s.tick}</span>
                        <span className="text-blue-300 shrink-0">u={s.motorBits}</span>
                        <span className="text-emerald-300/90 truncate max-w-[100px]">
                          {lang === 'ru' ? s.actionLabelRu : s.actionLabelEn}
                        </span>
                        <span className="text-cyan-300 truncate max-w-[110px]">{s.rawSummary}</span>
                      </div>
                    </RichTooltip>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ================= CENTER PANEL: MATHEMATICS (Expanded Robinson Diagram + Compact Current Hypothesis) ================= */}
        <section className="lg:col-span-5 min-h-0 flex flex-col border-r border-slate-800/90 bg-[#080d18] p-2.5 gap-2">
          <div className="flex items-center justify-between shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              {lang === 'ru' ? 'МАТЕМАТИКА · Диаграмма и Гипотеза' : 'MATHEMATICS · Diagram & Hypothesis'}
            </span>
            <div className="flex items-center gap-1.5 text-[10px] font-mono">
              <RichTooltip
                title={lang === 'ru' ? 'Обратный поток: Моторика u_t (Математика → Физика)' : 'Feedback: Motor u_t (Math → Physics)'}
                body={lang === 'ru' ? 'Выбранное теорией действие u_t отправляется влево на физический мир.' : 'Action u_t chosen by the theory flows left into the physical world.'}
              >
                <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-950/60 border border-blue-500/40 text-blue-300 cursor-help">
                  <ArrowLeft className="w-3 h-3" /> u_t
                </span>
              </RichTooltip>
              <RichTooltip
                title={lang === 'ru' ? 'Прямой поток: кадр датчика w_t (Физика → Математика)' : 'Forward: detector frame w_t (Physics → Math)'}
                body={lang === 'ru' ? 'Кадр единственного датчика w_t поступает в память и обновляет диаграмму.' : 'The single detector frame w_t enters memory and updates the diagram.'}
              >
                <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 cursor-help">
                  w_t <ArrowRight className="w-3 h-3" />
                </span>
              </RichTooltip>
            </div>
          </div>

          {/* Expanded Robinson Diagram inside Google-Maps ZoomPanFrame */}
          <div className="flex-1 min-h-[260px] flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-1 shrink-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                {lang === 'ru' ? 'Диаграмма Робинсона (колесо мыши — зум)' : 'Robinson Diagram (mouse wheel zoom)'}
              </span>
              <div className="flex items-center gap-2 text-[9px] font-mono">
                <span className="flex items-center gap-1 text-cyan-300">
                  <span className="w-2 h-0.5 bg-sky-400 inline-block rounded" /> f / ⊕
                </span>
                <span className="flex items-center gap-1 text-indigo-300">
                  <span className="w-2 h-0.5 bg-indigo-400 inline-block rounded" /> ⊗ / F₂
                </span>
                <span className="flex items-center gap-1 text-amber-300">
                  <span className="w-2 h-0.5 bg-amber-400 inline-block rounded" /> H / R
                </span>
                <span className="text-slate-400">
                  |D|={snap.totalSymbols} · {lang === 'ru' ? 'атомов' : 'atoms'}: {snap.diagramAtoms.length}
                </span>
              </div>
            </div>
            <ZoomPanFrame
              className="flex-1 min-h-0"
              hint={lang === 'ru' ? 'Колесо мыши: увеличить граф · ЛКМ: сдвиг' : 'Wheel: zoom graph · Drag: pan'}
            >
              <svg viewBox="0 0 480 280" className="w-full h-full">
                <defs>
                  <marker id="arrDiag" markerWidth="6" markerHeight="6" refX="12" refY="3" orient="auto">
                    <path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8" />
                  </marker>
                </defs>
                {snap.diagramNodes.length === 0 ? (
                  <text x="240" y="140" textAnchor="middle" fill="#64748b" fontSize="11" fontFamily="monospace">
                    {lang === 'ru' ? 'Граф диаграммы появится после 1-го шага' : 'Diagram graph appears after step 1'}
                  </text>
                ) : (
                  <>
                    {snap.diagramEdges.map((e, i) => {
                      const n1 = nodeById.get(e.from);
                      const n2 = nodeById.get(e.to);
                      if (!n1 || !n2) return null;
                      if (e.from === e.to) {
                        return (
                          <circle
                            key={i}
                            cx={n1.x}
                            cy={n1.y - 12}
                            r="9"
                            fill="none"
                            stroke="#34d399"
                            strokeWidth="1.2"
                          />
                        );
                      }
                      const col =
                        e.op === '⊗' || e.op === 'F₂'
                          ? '#818cf8'
                          : e.op === 'H' || e.op === 'R' || e.op === 'δ' || e.op === 'R_T'
                          ? '#fbbf24'
                          : '#38bdf8';
                      return (
                        <line
                          key={i}
                          x1={n1.x}
                          y1={n1.y}
                          x2={n2.x}
                          y2={n2.y}
                          stroke={col}
                          strokeOpacity={e.isRecent ? 0.95 : 0.35}
                          strokeWidth={e.isRecent ? 2 : 1}
                          markerEnd={snap.diagramNodes.length <= 30 ? 'url(#arrDiag)' : undefined}
                        />
                      );
                    })}
                    {snap.diagramNodes.map((n) => {
                      const dense = snap.diagramNodes.length > 30;
                      const isHov = hoveredNodeId === n.id;
                      const r = n.isConst ? 12 : dense ? 4.5 : 9.5;
                      return (
                        <g
                          key={n.id}
                          onMouseEnter={() => setHoveredNodeId(n.id)}
                          onMouseLeave={() => setHoveredNodeId(null)}
                          className="cursor-pointer"
                        >
                          <circle
                            cx={n.x}
                            cy={n.y}
                            r={isHov ? r + 2.5 : r}
                            fill={n.isConst ? '#065f46' : n.isRecent ? '#1e3a8a' : '#0f172a'}
                            stroke={isHov ? '#fbbf24' : n.isConst ? '#34d399' : n.isRecent ? '#38bdf8' : '#64748b'}
                            strokeWidth={n.isConst || isHov ? 2 : 1.2}
                          />
                          {(!dense || n.isConst || n.isRecent || isHov) && (
                            <text
                              x={n.x}
                              y={n.y + (dense ? -6 : 3)}
                              textAnchor="middle"
                              fontSize={dense ? '6.5' : '7.5'}
                              fontFamily="monospace"
                              fill="#f1f5f9"
                            >
                              {n.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </>
                )}
              </svg>
            </ZoomPanFrame>
            {snap.diagramAtoms.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 shrink-0">
                {snap.diagramAtoms.slice(0, 8).map((a, i) => (
                  <span key={i} className="shrink-0 text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                    {a}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Compact Current Hypothesis Under Test */}
          <div className="shrink-0 rounded-xl border border-slate-800 bg-[#0f1624] p-2.5 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {lang === 'ru' ? 'Текущая тестируемая гипотеза' : 'Current Hypothesis Under Test'}
              </span>
              <div className="flex items-center gap-1.5 text-[10px] font-mono">
                <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
                  Σ_t = {`{${snap.signature.join(', ')}}`}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                  |Aut|: {snap.autLabel}
                </span>
                {snap.discoveryMode && (
                  <span
                    className={`px-1.5 py-0.5 rounded border ${
                      snap.discoveryMode === 'mode2_invention'
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    {snap.discoveryMode === 'mode2_invention'
                      ? lang === 'ru'
                        ? 'Режим II: синтез вне банка'
                        : 'Mode II: synthesis'
                      : lang === 'ru'
                      ? 'Режим I: банк теорий'
                      : 'Mode I: bank'}
                  </span>
                )}
                {snap.leanPrunedCount > 0 && (
                  <RichTooltip
                    title={lang === 'ru' ? 'Дедуктивный фильтр Lean 4' : 'Lean 4 Deductive Filter'}
                    body={
                      lang === 'ru'
                        ? `Отсечено до эмпирической проверки: ${snap.leanPrunedCount} дедуктивных следствий и невозможных утверждений (0 лишних опытов, верифицировано в Lean 4).`
                        : `Pruned before empirical testing: ${snap.leanPrunedCount} deductive consequences and logical impossibilities (0 wasted trials, verified in Lean 4).`
                    }
                  >
                    <span className="px-1.5 py-0.5 rounded bg-violet-500/20 border border-violet-400/45 text-violet-200 cursor-help">
                      Lean 4: −{snap.leanPrunedCount}
                    </span>
                  </RichTooltip>
                )}
                <button
                  onClick={() => setShowTheory(true)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-200 text-[10px] font-semibold transition"
                >
                  <Maximize2 className="w-3 h-3" />
                  {lang === 'ru' ? 'Вся теория' : 'Full theory'}
                </button>
              </div>
            </div>

            {snap.factsCollected < snap.factsRequiredForPacking ? (
              <div className="flex items-center gap-2 text-[10px] font-mono">
                <span className="text-slate-400 shrink-0">
                  {lang === 'ru'
                    ? `До упаковки фактов: ${snap.factsCollected}/${snap.factsRequiredForPacking}`
                    : `Until packing: ${snap.factsCollected}/${snap.factsRequiredForPacking}`}
                </span>
                <div className="flex-1 h-1.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className="h-full transition-all bg-amber-400"
                    style={{
                      width: `${Math.min(100, (snap.factsCollected / snap.factsRequiredForPacking) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ) : featuredHypothesis ? (
              (() => {
                const ax = featuredHypothesis;
                const pct = Math.round(ax.confidence * 100);
                return (
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-[11px] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[12px] text-cyan-100 min-w-0 flex-1 overflow-x-auto">
                        <MathFormula latex={ax.schema.latex} />
                      </div>
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full border shrink-0 ${
                          foundOnData(ax)
                            ? 'bg-amber-400/25 text-amber-50 border-amber-300/70'
                            : isSchemeCard(ax)
                            ? 'bg-sky-400/25 text-sky-50 border-sky-300/70'
                            : statusBadge(ax.status)
                        }`}
                      >
                        {statusLabel(ax.status, foundOnData(ax), isSchemeCard(ax))} · {ax.trials}/{ax.confirmTarget}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            ax.status === 'confirmed_practice' ? 'bg-emerald-400' : 'bg-cyan-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-slate-300 w-14 text-right">
                        P = {pct}%
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center justify-between gap-2">
                      <span className="truncate">{lang === 'ru' ? ax.schema.descRu : ax.schema.descEn}</span>
                      {ax.witness && <span className="font-mono text-emerald-300 shrink-0">{ax.witness}</span>}
                    </div>
                  </div>
                );
              })()
            ) : null}

            {snap.verdictBanner && (
              <div
                className={`rounded-md border px-2 py-1 text-[10px] font-medium ${
                  snap.verdictBanner.status === 'law_found'
                    ? 'border-emerald-500/45 bg-emerald-950/25 text-emerald-200'
                    : snap.verdictBanner.status === 'no_tame_law'
                    ? 'border-rose-500/45 bg-rose-950/25 text-rose-200'
                    : 'border-amber-500/40 bg-amber-950/20 text-amber-200'
                }`}
              >
                {lang === 'ru' ? snap.verdictBanner.textRu : snap.verdictBanner.textEn}
              </div>
            )}
          </div>
        </section>

        {/* ================= RIGHT SIDEBAR: RECOGNIZED THEORY + LOG + COPYRIGHT ================= */}
        <aside className="lg:col-span-3 min-h-0 flex flex-col bg-[#0a0f1c] p-2.5 gap-2">
          {/* Recognized Theory Signal Button directly above Observation Log */}
          <button
            onClick={() => setShowTheory(true)}
            className={`w-full shrink-0 flex items-center justify-between gap-1.5 px-3 py-2 rounded-lg border text-[11px] transition ${
              snap.recognizedTheory
                ? 'bg-red-600 hover:bg-red-500 border-red-300 text-white shadow-md shadow-red-600/40 font-semibold'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <Sparkles className={`w-3.5 h-3.5 shrink-0 ${snap.recognizedTheory ? 'text-yellow-200' : 'text-slate-400'}`} />
              <span className="truncate">
                {snap.recognizedTheory
                  ? lang === 'ru'
                    ? `Теория распознана: ${snap.recognizedTheory.shortRu}`
                    : `Recognized: ${snap.recognizedTheory.shortEn}`
                  : lang === 'ru'
                  ? 'Открытая теория'
                  : 'Discovered Theory'}
              </span>
            </span>
            <span
              className={`font-mono text-[10px] px-1.5 rounded shrink-0 ${
                snap.recognizedTheory
                  ? 'bg-red-950/70 text-red-100 border border-red-300/40'
                  : 'bg-slate-950 text-slate-400'
              }`}
            >
              {snap.recognizedTheory
                ? snap.recognizedTheory.matchedCount
                : snap.axioms.filter((a) => a.confidence > 0).length}
            </span>
          </button>

          <div className="flex items-center justify-between shrink-0 border-b border-slate-800 pb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
              <ScrollText className="w-3.5 h-3.5 text-cyan-400" />
              {lang === 'ru' ? 'Журнал наблюдений и объяснений' : 'Observation & Explanation Log'}
            </span>
            <span className="text-[10px] font-mono text-slate-500">{snap.narrative.length}</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {snap.narrative.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400 leading-relaxed">
                {lang === 'ru'
                  ? 'Нажмите «Шаг» или «Авто» на панели «Физика», чтобы потактово проследить путь сигнала и рождение открытой теории.'
                  : 'Click "Step" or "Auto" in the Physics panel to trace signal flow and theory discovery tick by tick.'}
              </div>
            ) : (
              snap.narrative.map((entry) => {
                const border =
                  entry.highlight === 'axiom_confirmed'
                    ? 'border-emerald-500/60 bg-emerald-950/20'
                    : entry.highlight === 'axiom_refuted'
                    ? 'border-rose-500/60 bg-rose-950/20'
                    : entry.highlight === 'packing_started'
                    ? 'border-indigo-500/60 bg-indigo-950/25'
                    : entry.highlight === 'reduct' || entry.highlight === 'optics'
                    ? 'border-amber-500/60 bg-amber-950/20'
                    : 'border-slate-800 bg-slate-950/60';
                return (
                  <div key={entry.tick} className={`rounded-lg border p-2 text-[11px] space-y-1 ${border}`}>
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-cyan-300 font-bold">#{entry.tick}</span>
                      <span className="text-slate-400">{entry.phase}</span>
                    </div>
                    <div className="text-blue-200">
                      <span className="text-blue-400 font-semibold">1. </span>
                      {lang === 'ru' ? entry.motorTextRu : entry.motorTextEn}
                      {(entry.actionLabelRu || entry.actionLabelEn) && (
                        <span className="ml-1.5 inline-block text-[9px] font-mono px-1.5 py-0 rounded bg-blue-950/70 border border-blue-500/35 text-cyan-200">
                          {lang === 'ru' ? entry.actionLabelRu : entry.actionLabelEn}
                        </span>
                      )}
                      {godsEye && entry.godsEyeLabel && (
                        <span className="ml-1 inline-block text-[9px] font-mono text-violet-300">
                          [{entry.godsEyeLabel}]
                        </span>
                      )}
                    </div>
                    <div className="text-indigo-200">
                      <span className="text-indigo-400 font-semibold">2. </span>
                      {lang === 'ru' ? entry.sensorTextRu : entry.sensorTextEn}
                    </div>
                    <div className="text-amber-200">
                      <span className="text-amber-400 font-semibold">3. </span>
                      {lang === 'ru' ? entry.memoryTextRu : entry.memoryTextEn}
                    </div>
                    <div className="text-emerald-200 border-t border-slate-800/80 pt-1">
                      <span className="text-emerald-400 font-semibold">4. </span>
                      {lang === 'ru' ? entry.theoryTextRu : entry.theoryTextEn}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer with mathem.at copyright */}
          <div className="shrink-0 pt-1.5 border-t border-slate-800/90 flex items-center justify-between text-[10px] font-mono text-slate-400">
            <a
              href="https://mathem.at"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-cyan-300 transition underline decoration-dotted decoration-slate-600"
            >
              © mathem.at
            </a>
            <span className="text-slate-600">
              {lang === 'ru' ? 'теоретико-модельный агент' : 'model-theoretic agent'}
            </span>
          </div>
        </aside>
      </main>

      {showLean && <LeanModal lang={lang} code={agent.exportLean4()} onClose={() => setShowLean(false)} />}
      <TheoryModal
        open={showTheory}
        onClose={() => setShowTheory(false)}
        onOpenLean={() => setShowLean(true)}
        onOpenRegistry={(anchorId) => {
          setShowTheory(false);
          openRegistryAt(anchorId);
        }}
        lang={lang}
        snap={snap}
        worldTitle={(() => {
          const base = lang === 'ru' ? cart.titleRu : cart.titleEn;
          const sub = cart.getSubOption?.();
          if (cartridgeId === 'infinite_zq') {
            return sub === 'Q'
              ? lang === 'ru' ? 'Рациональные Q' : 'Rationals Q'
              : sub === 'Z_mixed'
              ? lang === 'ru' ? 'Целые ⟨Z; R⟩ (Режим II)' : 'Integers ⟨Z; R⟩ (Mode II)'
              : lang === 'ru' ? 'Целые Z' : 'Integers Z';
          }
          if (cartridgeId === 'plane_inv' && sub) {
            const p = PLANE_LAWS.find((l) => l.id === sub);
            return p ? `${base} · ${lang === 'ru' ? p.ru : p.en}` : base;
          }
          if (cartridgeId === 'kepler_custom' && sub) {
            const k = KEPLER_PRESETS.find((l) => l.id === sub);
            return k ? `${base} · ${lang === 'ru' ? k.ru : k.en}` : base;
          }
          if (cartridgeId === 'collatz' && sub) {
            return `${base} · ${sub}`;
          }
          return base;
        })()}
      />
      <RegistryModal
        open={showRegistry}
        onClose={() => setShowRegistry(false)}
        lang={lang}
        focusAnchorId={registryFocusAnchor}
        activeTheoryAnchorId={snap.recognizedTheory?.theoryAnchorId ?? null}
        activeAnchorIds={
          new Set(
            snap.axioms
              .filter((a) => (a.status === 'confirmed_practice' || a.status === 'derived_lean') && a.schema.registryAnchorId)
              .map((a) => a.schema.registryAnchorId!)
          )
        }
      />
      <HelpModal open={showHelp} onClose={() => setShowHelp(false)} lang={lang} />
      {showCustomInput && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowCustomInput(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#0c1220] p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm font-semibold text-cyan-200">
              {lang === 'ru'
                ? 'Ввод своих точек (x, y) или числового ряда'
                : 'Enter custom (x, y) points or 1D sequence'}
            </div>
            <div className="text-[11px] text-slate-400">
              {lang === 'ru'
                ? 'По одной паре «x, y» на строку, либо одна строка чисел «a0, a1, a2, ...» (превратится в фазовые пары (a_t, a_{t+1})).'
                : 'One "x, y" pair per line, or a single line "a0, a1, a2, ..." (mapped to phase pairs (a_t, a_{t+1})).'}
            </div>
            <textarea
              value={customDraft}
              onChange={(e) => setCustomDraft(e.target.value)}
              rows={8}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 font-mono text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
              placeholder="0.72, 0.0&#10;0.68, 0.21&#10;..."
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowCustomInput(false)}
                className="px-3 py-1 rounded-md border border-slate-700 bg-slate-900 text-xs text-slate-300"
              >
                {lang === 'ru' ? 'Отмена' : 'Cancel'}
              </button>
              <button
                onClick={() => {
                  const pts = parseCustomPointsText(customDraft);
                  if (pts.length >= 2 && cart.setCustomPoints) {
                    cart.setCustomPoints(pts);
                    agent.reset();
                    agent.runSteps(Math.min(pts.length - 1, 25));
                    forceRender();
                  }
                  setShowCustomInput(false);
                }}
                className="px-3 py-1 rounded-md bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
              >
                {lang === 'ru' ? 'Применить и исследовать' : 'Apply & Analyze'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
