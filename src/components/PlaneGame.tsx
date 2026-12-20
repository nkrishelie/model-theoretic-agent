import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Grid, HelpCircle, Pause, Play, RefreshCw, Sparkles, StepForward, Target, Zap } from 'lucide-react';
import { PlaneCNS, PlaneCNSObservation } from '../engine/planeCNS';
import { PlaneDemiurge } from '../engine/planeDemiurge';
import {
  cellToCenter,
  PlaneEvent,
  PlaneLawId,
  PlanePoint,
  PlaneWorld,
  PlaneWorldConfig,
  RETINA_DIM,
} from '../engine/planeWorld';
import { Language } from '../engine/types';

interface PlaneGameProps {
  lang: Language;
}

const LAWS: { id: PlaneLawId; ru: string; en: string }[] = [
  { id: 'central_inversion', ru: 'Центральная инверсия', en: 'Central Inversion' },
  { id: 'mirror_axis', ru: 'Осевое отражение', en: 'Axis Reflection' },
  { id: 'rotation_90', ru: 'Поворот на 90°', en: '90° Rotation' },
  { id: 'attractor_snap', ru: 'Два аттрактора', en: 'Two Attractors' },
];

const ORBIT_COLORS = [
  { bg: 'bg-emerald-500/25', border: 'border-emerald-400/70', text: 'text-emerald-200', hex: '#34d399' },
  { bg: 'bg-cyan-500/20', border: 'border-cyan-400/60', text: 'text-cyan-200', hex: '#22d3ee' },
  { bg: 'bg-violet-500/25', border: 'border-violet-400/60', text: 'text-violet-200', hex: '#a78bfa' },
  { bg: 'bg-amber-500/20', border: 'border-amber-400/60', text: 'text-amber-200', hex: '#fbbf24' },
  { bg: 'bg-slate-800/70', border: 'border-slate-700', text: 'text-slate-300', hex: '#94a3b8' },
];

export const PlaneGame: React.FC<PlaneGameProps> = ({ lang }) => {
  const [config, setConfig] = useState<PlaneWorldConfig>({
    law: 'central_inversion',
    sigma: 0,
    noiseFlash: false,
    allowMotorShift: false,
    offsetCenter: false,
    superResolution: false,
    seed: 101,
  });

  const [autoAgent, setAutoAgent] = useState(false);
  const [godsEye, setGodsEye] = useState(false);
  const [hoverPt, setHoverPt] = useState<PlanePoint | null>(null);
  const [hoverAgentBtn, setHoverAgentBtn] = useState(false);
  const [hoveredCell, setHoveredCell] = useState<number | null>(null);
  const [hoveredFineSym, setHoveredFineSym] = useState<string | null>(null);
  const [autoSuperResBanner, setAutoSuperResBanner] = useState(false);
  const [showAutHelp, setShowAutHelp] = useState(false);
  const [, setVersion] = useState(0);

  const worldRef = useRef(new PlaneWorld(config));
  const cnsRef = useRef(new PlaneCNS());
  const demRef = useRef(new PlaneDemiurge());
  const eventHistoryRef = useRef<PlaneEvent[]>([]);
  const lastObsRef = useRef<PlaneCNSObservation | null>(null);

  const forceRender = useCallback(() => setVersion((v) => v + 1), []);

  const resetAll = useCallback(
    (nextCfg: PlaneWorldConfig) => {
      setAutoAgent(false);
      setConfig(nextCfg);
      worldRef.current = new PlaneWorld(nextCfg);
      cnsRef.current = new PlaneCNS();
      demRef.current = new PlaneDemiurge();
      eventHistoryRef.current = [];
      lastObsRef.current = null;
      setHoveredCell(null);
      setHoveredFineSym(null);
      setAutoSuperResBanner(false);
      forceRender();
    },
    [forceRender]
  );

  const processEvent = useCallback(
    (ev: PlaneEvent) => {
      eventHistoryRef.current.push(ev);
      if (eventHistoryRef.current.length > 35) eventHistoryRef.current.shift();
      const obs = cnsRef.current.observe(ev);
      lastObsRef.current = obs;
      demRef.current.step(obs, cnsRef.current);
      if (demRef.current.needsSuperResolution() && !worldRef.current.getConfig().superResolution) {
        worldRef.current.updateConfig({ superResolution: true });
        setConfig((prev) => ({ ...prev, superResolution: true }));
        setAutoSuperResBanner(true);
      }
      forceRender();
    },
    [forceRender]
  );

  const handleAgentStep = useCallback(() => {
    const plan = demRef.current.planNextProbe(cnsRef.current);
    const ev = worldRef.current.stepAgentProbe(plan.targetCell);
    processEvent(ev);
  }, [processEvent]);

  useEffect(() => {
    if (!autoAgent) return;
    const id = setInterval(() => {
      handleAgentStep();
    }, 550);
    return () => clearInterval(id);
  }, [autoAgent, handleAgentStep]);

  const handleToggleMotorShift = () => {
    const nextVal = !config.allowMotorShift;
    const nextCfg = { ...config, allowMotorShift: nextVal };
    setConfig(nextCfg);
    worldRef.current.updateConfig({ allowMotorShift: nextVal });
    if (nextVal) {
      const pairs = worldRef.current.sweepAllNeighbors();
      const adjAtoms = cnsRef.current.observeNeighborPairs(pairs, worldRef.current.getTick());
      demRef.current.ingestNeighborAtoms(adjAtoms, worldRef.current.getTick());
    }
    forceRender();
  };

  const handleToggleNoiseFlash = () => {
    const nextVal = !config.noiseFlash;
    setConfig({ ...config, noiseFlash: nextVal });
    worldRef.current.updateConfig({ noiseFlash: nextVal });
    forceRender();
  };

  const handleToggleOffsetCenter = () => {
    const nextVal = !config.offsetCenter;
    setConfig({ ...config, offsetCenter: nextVal });
    worldRef.current.updateConfig({ offsetCenter: nextVal });
    forceRender();
  };

  const handleToggleSuperResolution = () => {
    const nextVal = !config.superResolution;
    setConfig({ ...config, superResolution: nextVal });
    worldRef.current.updateConfig({ superResolution: nextVal });
    demRef.current.setSuperResolution(nextVal);
    if (!nextVal) setAutoSuperResBanner(false);
    forceRender();
  };

  const handleSwitchLawLive = (newLaw: PlaneLawId) => {
    setConfig({ ...config, law: newLaw });
    worldRef.current.setLawKeepMemory(newLaw);
    forceRender();
  };

  const toPlaneCoords = (e: React.MouseEvent<SVGSVGElement>): PlanePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    return { x: Math.max(-0.98, Math.min(0.98, nx)), y: Math.max(-0.98, Math.min(0.98, ny)) };
  };

  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const pt = toPlaneCoords(e);
    const ev = worldRef.current.stepMouse(pt);
    processEvent(ev);
  };

  const mapSvgX = (x: number) => 200 + x * 175;
  const mapSvgY = (y: number) => 150 - y * 135;

  const evHist = eventHistoryRef.current;
  const lastEv = evHist.length > 0 ? evHist[evHist.length - 1] : null;
  const tick = lastEv?.tick ?? 0;
  const planned = demRef.current.planNextProbe(cnsRef.current);
  const plannedPt = cellToCenter(planned.targetCell);
  const showPlannedReticle = tick > 0 || hoverAgentBtn;

  const orbits = demRef.current.getOrbits();
  const symToOrbitColor = new Map<string, number>();
  const symToOrbitLabel = new Map<string, string>();
  for (const orb of orbits) {
    for (const m of orb.members) {
      symToOrbitColor.set(m, orb.colorIdx);
      symToOrbitLabel.set(m, lang === 'ru' ? orb.labelRu : orb.labelEn);
    }
  }

  const sigStages = demRef.current.getSignatureStages();
  const hypotheses = demRef.current.getHypotheses();
  const thoughts = demRef.current.getThoughts(lang);
  const respTable = demRef.current.getRespTable();
  const respMap = new Map<string, string>(respTable);
  const autLabel = demRef.current.getAutLabel();
  const c0Sym = demRef.current.getConstantC0();
  const lastInsight = demRef.current.getLastInsight(lang);
  const clusters = cnsRef.current.getClusters();
  const clusterByCell = new Map(clusters.map((c) => [c.motorCellHint, c]));

  const graphNodes = Array.from(new Set(respTable.flatMap(([a, b]) => [a, b]))).slice(0, 25);

  // Build hover inspector details for any hovered cell (from 5x5 grid OR from transition graph)
  const hoveredCluster = hoveredCell !== null ? clusterByCell.get(hoveredCell) ?? null : null;
  const hoveredSym = hoveredCluster?.symbol ?? null;
  const hoveredRow = hoveredCell !== null ? Math.floor(hoveredCell / 5) + 1 : 0;
  const hoveredCol = hoveredCell !== null ? (hoveredCell % 5) + 1 : 0;
  const hoveredOut = hoveredSym ? respMap.get(hoveredSym) ?? null : null;

  return (
    <div className="flex flex-col gap-3 p-4 max-w-[1600px] w-full mx-auto">
      {/* Control strip */}
      <div className="rounded-xl border border-slate-800 bg-[#0f1624] p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleAgentStep}
            onMouseEnter={() => setHoverAgentBtn(true)}
            onMouseLeave={() => setHoverAgentBtn(false)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white font-semibold shadow-sm shadow-cyan-500/20"
            title={lang === 'ru' ? 'Агент сам подаст импульс в выбранную им клетку' : 'Agent actively probes its planned cell'}
          >
            <StepForward className="w-4 h-4" />
            {lang === 'ru' ? 'Ход агента (+1 клик)' : 'Agent Step (+1 probe)'}
          </button>

          <button
            onClick={() => setAutoAgent((a) => !a)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border font-medium ${
              autoAgent
                ? 'bg-rose-600/80 border-rose-500 text-white'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            {autoAgent ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
            {autoAgent
              ? lang === 'ru'
                ? 'Пауза'
                : 'Pause'
              : lang === 'ru'
              ? 'Авто-шаги агента'
              : 'Auto-step Agent'}
          </button>

          <button
            onClick={() => resetAll(config)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {lang === 'ru' ? 'Сброс' : 'Reset'}
          </button>

          <div className="h-5 w-px bg-slate-800 mx-0.5" />

          <button
            onClick={handleToggleMotorShift}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border transition ${
              config.allowMotorShift
                ? 'bg-indigo-600/30 border-indigo-400 text-indigo-200 font-medium'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title={
              lang === 'ru'
                ? 'Акт 2: добавляет отношение соседства датчиков N(x,y) и сжимает |Aut| до симметрий квадрата'
                : 'Act 2: adds empirical receptor adjacency N(x,y) and collapses |Aut| to square symmetries'
            }
          >
            <Grid className="w-3.5 h-3.5" />
            {lang === 'ru' ? 'Моторный сдвиг N(x,y)' : 'Motor Shift N(x,y)'}
          </button>

          <button
            onClick={handleToggleNoiseFlash}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border transition ${
              config.noiseFlash
                ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title={
              lang === 'ru'
                ? 'Подмешивает бесполезный 26-й бит цвета вспышки, чтобы показать редукт ради возврата |Aut|'
                : 'Injects a useless 26th flash bit to demonstrate reduct restoring |Aut|'
            }
          >
            <Zap className="w-3.5 h-3.5" />
            {lang === 'ru' ? 'Шумовой бит Flash (редукт)' : 'Noise Bit Flash (reduct)'}
          </button>

          <button
            onClick={handleToggleOffsetCenter}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border transition ${
              config.offsetCenter
                ? 'bg-rose-500/20 border-rose-400/70 text-rose-200 font-medium'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title={
              lang === 'ru'
                ? 'Смещает центр симметрии плоскости на (0.14, -0.09): центр больше не совпадает с сеткой пикселей 5×5, одна клетка скрывает разные состояния мира'
                : 'Offsets plane symmetry center to (0.14, -0.09): center no longer aligns with 5×5 pixel grid, so one pixel hides multiple states'
            }
          >
            {lang === 'ru' ? 'Сдвинутый центр (тоньше пикселя)' : 'Offset center (sub-pixel)'}
          </button>

          <button
            onClick={handleToggleSuperResolution}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border transition ${
              config.superResolution
                ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200 font-medium'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title={
              lang === 'ru'
                ? 'Микро-сдвиги глаза (δ=0.1 в 4 стороны): новый сорт объектов в M^eq по кортежу откликов, различающий под-области внутри пикселя'
                : 'Eye micro-shifts (δ=0.1 in 4 directions): new M^eq sort of response tuples resolving sub-pixel regions'
            }
          >
            {lang === 'ru' ? 'Микро-сдвиги глаза M^eq' : 'Eye micro-shifts M^eq'}
          </button>

          <button
            onClick={() => setGodsEye((g) => !g)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md border ${
              godsEye
                ? 'bg-violet-600/30 border-violet-400 text-violet-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            {godsEye ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {lang === 'ru' ? 'Глаз Бога' : "God's Eye"}
          </button>
        </div>

        {/* Live law switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400 mr-1">
            {lang === 'ru' ? 'Закон вселенной (можно менять на лету):' : 'Hidden world law (switch live):'}
          </span>
          {LAWS.map((l) => (
            <button
              key={l.id}
              onClick={() => handleSwitchLawLive(l.id)}
              className={`px-2 py-1 rounded border text-[11px] transition ${
                config.law === l.id
                  ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200 font-semibold'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {lang === 'ru' ? l.ru : l.en}
            </button>
          ))}
        </div>
      </div>

      {/* Planned next probe + |Aut| banner with rich tooltip */}
      <div className="relative rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-cyan-200">
          <Target className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="font-semibold">
            {lang === 'ru' ? 'План следующего хода агента:' : 'Agent next planned experiment:'}
          </span>
          <span className="text-slate-200">{lang === 'ru' ? planned.reasonRu : planned.reasonEn}</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
            {lang === 'ru' ? 'Такт' : 'Tick'}: {tick}
          </span>
          <button
            type="button"
            onMouseEnter={() => setShowAutHelp(true)}
            onMouseLeave={() => setShowAutHelp(false)}
            onClick={() => setShowAutHelp((v) => !v)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25"
          >
            |Aut| = {autLabel}
            <HelpCircle className="w-3 h-3 opacity-80" />
          </button>
        </div>
        {showAutHelp && (
          <div className="absolute right-3 top-full mt-1.5 z-30 max-w-md rounded-lg border border-emerald-500/40 bg-[#0b1222] p-3 text-[11px] text-slate-200 shadow-xl">
            <div className="font-semibold text-emerald-300 mb-1">
              {lang === 'ru' ? 'Что означает |Aut(M_t)|?' : 'What does |Aut(M_t)| mean?'}
            </div>
            {lang === 'ru'
              ? 'Число перестановок датчиков, сохраняющих все открытые агентом факты. Символы s1, s2... — это рабочие свидетели диаграммы, а НЕ константы сигнатуры: если бы все 25 матриц были константами с рождения, |Aut| упал бы до 1 и обобщение исчезло бы.'
              : 'Number of permutations of sensors preserving all discovered facts. Symbols s1, s2... are diagram witnesses, NOT signature constants: if all 25 matrices were constants from birth, |Aut| would collapse to 1 and generalization would vanish.'}
          </div>
        )}
      </div>

      {/* Auto-activated superresolution notification banner */}
      {autoSuperResBanner && (
        <div className="rounded-lg border border-emerald-500/50 bg-emerald-950/35 px-3.5 py-2 text-xs text-emerald-200 flex items-center justify-between gap-2">
          <span>
            {lang === 'ru'
              ? 'Обнаружен предел разрешения сетчатки 5×5: один пиксель дает чередующиеся отклики без смены закона! Агент автоматически включил микро-сдвиги глаза (сорт Fine(x) = S×{0,1}⁴/E в M^eq).'
              : 'Retina 5×5 resolution limit detected: a single pixel yields alternating responses without law change! Agent automatically enabled eye micro-shifts (Fine(x) = S×{0,1}⁴/E in M^eq).'}
          </span>
          <button
            onClick={() => setAutoSuperResBanner(false)}
            className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-900/60 hover:bg-emerald-800/60 text-emerald-200 shrink-0"
          >
            OK
          </button>
        </div>
      )}

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT: Continuous Universe + 5x5 Binary Retina */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <section className="rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-col gap-2.5">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                {lang === 'ru'
                  ? '1. Континуальная вселенная ℝ² (кликайте в любую точку!)'
                  : '1. Continuous Universe ℝ² (click any point!)'}
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {lang === 'ru'
                  ? 'Мир непрерывен, а сетка 5×5 — это 25 бинарных фоторецепторов на входе в ЦНС. Синяя точка — вход, бирюзовая — отклик.'
                  : 'World is continuous; the 5×5 grid is a 25-bit binary receptor matrix. Blue dot is input, cyan is response.'}
              </p>
            </div>

            <div className="rounded-lg bg-[#070b13] border border-slate-800 overflow-hidden">
              <svg
                viewBox="0 0 400 300"
                className="w-full h-[260px] cursor-crosshair select-none"
                onClick={handleCanvasClick}
                onMouseMove={(e) => setHoverPt(toPlaneCoords(e))}
                onMouseLeave={() => setHoverPt(null)}
              >
                <defs>
                  <marker id="arrowP" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                    <path d="M0,0 L6,3 L0,6 Z" fill="#22d3ee" />
                  </marker>
                </defs>

                {/* 5x5 receptor projection grid over continuous [-1, 1]^2 */}
                {[-0.6, -0.2, 0.2, 0.6].map((g) => (
                  <React.Fragment key={g}>
                    <line x1={mapSvgX(g)} y1={mapSvgY(1)} x2={mapSvgX(g)} y2={mapSvgY(-1)} stroke="#1e293b" strokeDasharray="2 3" />
                    <line x1={mapSvgX(-1)} y1={mapSvgY(g)} x2={mapSvgX(1)} y2={mapSvgY(g)} stroke="#1e293b" strokeDasharray="2 3" />
                  </React.Fragment>
                ))}
                <rect
                  x={mapSvgX(-1)}
                  y={mapSvgY(1)}
                  width={mapSvgX(1) - mapSvgX(-1)}
                  height={mapSvgY(-1) - mapSvgY(1)}
                  fill="none"
                  stroke="#334155"
                />

                {/* Highlight hovered cell on continuous plane */}
                {hoveredCell !== null && (() => {
                  const cx = hoveredCell % 5;
                  const cy = Math.floor(hoveredCell / 5);
                  const x1 = mapSvgX(-1 + cx * 0.4);
                  const y1 = mapSvgY(1 - cy * 0.4);
                  const w = mapSvgX(-0.6) - mapSvgX(-1);
                  const h = mapSvgY(0.6) - mapSvgY(1);
                  return (
                    <rect
                      x={x1}
                      y={y1}
                      width={w}
                      height={h}
                      fill="#22d3ee"
                      fillOpacity="0.12"
                      stroke="#38bdf8"
                      strokeWidth="1.2"
                    />
                  );
                })()}

                {godsEye && (
                  <g opacity={0.85}>
                    <circle cx={mapSvgX(0)} cy={mapSvgY(0)} r="6" fill="none" stroke="#a78bfa" strokeWidth="2" />
                    {config.law === 'mirror_axis' && (
                      <line x1={mapSvgX(0)} y1={mapSvgY(1)} x2={mapSvgX(0)} y2={mapSvgY(-1)} stroke="#a78bfa" strokeWidth="2" strokeDasharray="5 4" />
                    )}
                  </g>
                )}

                {/* Planned next agent probe reticle (only shown after first step or on hover over Agent Step button!) */}
                {showPlannedReticle && (
                  <g opacity={0.9}>
                    <circle
                      cx={mapSvgX(plannedPt.x)}
                      cy={mapSvgY(plannedPt.y)}
                      r="11"
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                    />
                    <circle cx={mapSvgX(plannedPt.x)} cy={mapSvgY(plannedPt.y)} r="2.2" fill="#38bdf8" />
                    <text
                      x={mapSvgX(plannedPt.x)}
                      y={mapSvgY(plannedPt.y) - 14}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontFamily="monospace"
                      fill="#7dd3fc"
                    >
                      {lang === 'ru' ? 'цель агента' : 'agent target'}
                    </text>
                  </g>
                )}

                {/* Recent continuous transitions */}
                {evHist.slice(-14).map((ev, idx, arr) => {
                  const isLatest = idx === arr.length - 1;
                  return (
                    <g key={ev.tick} opacity={isLatest ? 1 : 0.22}>
                      <line
                        x1={mapSvgX(ev.godsEye.input.x)}
                        y1={mapSvgY(ev.godsEye.input.y)}
                        x2={mapSvgX(ev.godsEye.output.x)}
                        y2={mapSvgY(ev.godsEye.output.y)}
                        stroke={ev.flashBit === 1 ? '#fbbf24' : '#22d3ee'}
                        strokeWidth={isLatest ? 2.2 : 1}
                        markerEnd={isLatest ? 'url(#arrowP)' : undefined}
                      />
                      <circle cx={mapSvgX(ev.godsEye.input.x)} cy={mapSvgY(ev.godsEye.input.y)} r={isLatest ? 4.5 : 2} fill="#3b82f6" />
                      <circle cx={mapSvgX(ev.godsEye.output.x)} cy={mapSvgY(ev.godsEye.output.y)} r={isLatest ? 5 : 2.2} fill="#22d3ee" />
                    </g>
                  );
                })}

                {hoverPt && (
                  <circle cx={mapSvgX(hoverPt.x)} cy={mapSvgY(hoverPt.y)} r="5" fill="none" stroke="#60a5fa" strokeOpacity="0.7" />
                )}
              </svg>
            </div>
          </section>

          {/* 5x5 Binary Receptor Matrix {0, 1}^25 colored by Aut Orbits + Live Hover Inspector */}
          <section className="rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  {lang === 'ru'
                    ? '2. Бинарная сетчатка 5×5 ({0, 1}²⁵) и орбиты Aut'
                    : '2. 5×5 Binary Retina ({0, 1}²⁵) & Aut Orbits'}
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {lang === 'ru'
                    ? 'Наведите курсор на любую клетку или узел графа справа, чтобы увидеть ее битовую матрицу и статус в теории.'
                    : 'Hover any cell or graph node on the right to inspect its 5×5 bit matrix and model-theoretic status.'}
                </p>
              </div>
              {lastEv?.flashBit !== null && lastEv?.flashBit !== undefined && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200">
                  Flash={lastEv.flashBit}
                </span>
              )}
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: RETINA_DIM }).map((_, cellIdx) => {
                const sym = cnsRef.current.getSymbolForCell(cellIdx);
                const inBit = lastEv ? lastEv.inputBits[cellIdx] : 0;
                const outBit = lastEv ? lastEv.outputBits[cellIdx] : 0;
                const isTarget = showPlannedReticle && planned.targetCell === cellIdx;
                const isHovered = hoveredCell === cellIdx;
                const orbColorIdx = sym !== null ? symToOrbitColor.get(sym) : undefined;
                const palette = orbColorIdx !== undefined ? ORBIT_COLORS[orbColorIdx % ORBIT_COLORS.length] : null;
                const isC0 = sym !== null && sym === c0Sym;

                return (
                  <button
                    key={cellIdx}
                    onMouseEnter={() => setHoveredCell(cellIdx)}
                    onMouseLeave={() => setHoveredCell(null)}
                    onClick={() => {
                      const ev = worldRef.current.stepMouse(cellToCenter(cellIdx));
                      processEvent(ev);
                    }}
                    className={`relative rounded-lg border p-1.5 flex flex-col items-center justify-center transition h-13 font-mono ${
                      palette
                        ? `${palette.bg} ${palette.border} ${palette.text}`
                        : 'bg-slate-950/70 border-slate-800 text-slate-500 hover:border-slate-600'
                    } ${isHovered ? 'ring-2 ring-amber-400 scale-[1.03]' : isTarget ? 'ring-2 ring-cyan-400/75' : ''}`}
                  >
                    <div className="flex items-center gap-1 text-[10px]">
                      <span className={inBit ? 'text-blue-400 font-bold' : 'text-slate-600'}>{inBit}</span>
                      <span className="text-slate-700">/</span>
                      <span className={outBit ? 'text-cyan-300 font-bold' : 'text-slate-600'}>{outBit}</span>
                    </div>
                    <div className="text-[11px] font-semibold mt-0.5">
                      {isC0 ? `c0 (${sym})` : sym ?? '·'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Instant Hover Inspector Card for cell / graph node */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-2.5 text-[11px] min-h-[76px] flex items-center gap-3">
              {hoveredCell !== null ? (
                <>
                  {/* Mini 5x5 bit-matrix preview */}
                  <div className="grid grid-cols-5 gap-0.5 p-1 rounded bg-slate-900 border border-slate-700 shrink-0">
                    {Array.from({ length: RETINA_DIM }).map((_, i) => (
                      <div
                        key={i}
                        className={`w-2 h-2 rounded-[1px] ${i === hoveredCell ? 'bg-cyan-400' : 'bg-slate-800'}`}
                      />
                    ))}
                  </div>
                  <div className="space-y-0.5 text-slate-300">
                    <div className="font-mono text-cyan-300 font-semibold">
                      {hoveredSym
                        ? hoveredSym === c0Sym
                          ? `${hoveredSym} → c0 ∈ dcl(∅)`
                          : `${hoveredSym} (${lang === 'ru' ? 'свидетель диаграммы' : 'diagram witness'})`
                        : lang === 'ru'
                        ? `Датчик #${hoveredCell + 1} (еще не срабатывал)`
                        : `Sensor #${hoveredCell + 1} (unseen)`}
                      <span className="text-slate-500 font-normal ml-2">
                        [{lang === 'ru' ? `стр. ${hoveredRow}, стлб. ${hoveredCol}` : `r${hoveredRow}, c${hoveredCol}`}]
                      </span>
                    </div>
                    {hoveredSym ? (
                      <>
                        <div>
                          {lang === 'ru' ? 'Переход:' : 'Transition:'}{' '}
                          <span className="font-mono text-emerald-300">
                            {hoveredOut ? `Resp(${hoveredSym}, ${hoveredOut})` : lang === 'ru' ? 'еще не проверен как вход' : 'not yet probed as input'}
                          </span>
                          {symToOrbitLabel.get(hoveredSym) && (
                            <span className="text-slate-400 ml-2">· {symToOrbitLabel.get(hoveredSym)}</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {hoveredFineSym && hoveredFineSym.includes('·') ? (
                            <span className="font-mono text-emerald-300">
                              {lang === 'ru' ? 'Микро-код сдвига (→ ← ↑ ↓): ' : 'Micro-shift code (→ ← ↑ ↓): '}
                              {hoveredFineSym.split('·')[1]} ({lang === 'ru' ? '1 = пересечена граница ячейки' : '1 = crossed cell border'})
                            </span>
                          ) : hoveredSym === c0Sym
                            ? lang === 'ru'
                              ? 'Одноэлементная орбита Aut → повышена до настоящей константы сигнатуры c0.'
                              : 'Singleton Aut-orbit → promoted to a true signature constant c0.'
                            : lang === 'ru'
                            ? 'НЕ константа сигнатуры: заводится лениво при встрече (из 2²⁵ возможных матриц), чтобы не убивать симметрии |Aut|.'
                            : 'NOT a signature constant: allocated lazily (out of 2²⁵ bit matrices) so |Aut| symmetries stay intact.'}
                        </div>
                      </>
                    ) : (
                      <div className="text-[10px] text-slate-400">
                        {lang === 'ru'
                          ? 'Кликните по этой клетке, чтобы подать сигнал именно на этот бинарный фоторецептор.'
                          : 'Click this cell to fire this specific binary photoreceptor.'}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-slate-500 italic">
                  {lang === 'ru'
                    ? 'Наведите курсор на клетку сетчатки 5×5 или узел графа справа, чтобы посмотреть его 25-битную матрицу, переход и орбиту Aut.'
                    : 'Hover over any 5×5 retina cell or graph node to inspect its 25-bit matrix, transition, and Aut orbit.'}
                </div>
              )}
            </div>

            {/* Orbit Legend */}
            {orbits.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {orbits.map((orb) => {
                  const pal = ORBIT_COLORS[orb.colorIdx % ORBIT_COLORS.length];
                  return (
                    <span
                      key={orb.id}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${pal.bg} ${pal.border} ${pal.text}`}
                    >
                      {lang === 'ru' ? orb.labelRu : orb.labelEn}
                    </span>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT: Transition Graph + Robinson Diagram Strip + Signature Evolution & Hypotheses */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Transition Graph */}
          <section className="rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  {lang === 'ru'
                    ? '3. Граф переходов диаграммы (Орбиты f и фактор-сорт M^eq)'
                    : '3. Diagram Transition Graph (f-Orbits & Quotient Sort M^eq)'}
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {lang === 'ru'
                    ? 'Наведите на любой узел s_k — подсветится его клетка на сетчатке слева. Петля ↺ означает неподвижную точку Resp(s, s).'
                    : 'Hover any node s_k to highlight its cell on the 5×5 retina. Loop ↺ marks a fixed point Resp(s, s).'}
                </p>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
                {respTable.length} / {RETINA_DIM}
              </span>
            </div>

            <div className="rounded-lg bg-[#070b13] border border-slate-800 overflow-hidden">
              <svg viewBox="0 0 520 205" className="w-full h-44">
                <defs>
                  <marker id="arrowG" markerWidth="6" markerHeight="6" refX="14" refY="3" orient="auto">
                    <path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8" />
                  </marker>
                  <marker id="arrowLoop" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
                    <path d="M0,0 L5,2.5 L0,5 Z" fill="#34d399" />
                  </marker>
                </defs>
                {graphNodes.length === 0 ? (
                  <text x="260" y="106" textAnchor="middle" fill="#64748b" fontSize="12" fontFamily="monospace">
                    {lang === 'ru'
                      ? 'Нажмите «Ход агента (+1 клик)» или кликните в плоскость слева'
                      : 'Press "Agent Step (+1 probe)" or click on the plane to begin'}
                  </text>
                ) : (
                  (() => {
                    const pos = new Map<string, { x: number; y: number }>();
                    const cx = 260;
                    const cy = 108;
                    graphNodes.forEach((sym, i) => {
                      const angle = (i / Math.max(1, graphNodes.length)) * Math.PI * 2 - Math.PI / 2;
                      const rx = graphNodes.length <= 2 ? 95 : 190;
                      const ry = graphNodes.length <= 2 ? 0 : 72;
                      pos.set(sym, {
                        x: graphNodes.length === 1 ? cx : cx + Math.cos(angle) * rx,
                        y: graphNodes.length === 1 ? cy : cy + Math.sin(angle) * ry,
                      });
                    });
                    return (
                      <>
                        {respTable.map(([a, b]) => {
                          const pa = pos.get(a);
                          const pb = pos.get(b);
                          if (!pa || !pb) return null;
                          if (a === b) {
                            // Clear curved self-loop arrow above the node
                            return (
                              <g key={`self-${a}`}>
                                <path
                                  d={`M ${pa.x - 8} ${pa.y - 10} C ${pa.x - 22} ${pa.y - 36}, ${pa.x + 22} ${pa.y - 36}, ${pa.x + 8} ${pa.y - 12}`}
                                  fill="none"
                                  stroke="#34d399"
                                  strokeWidth="1.6"
                                  markerEnd="url(#arrowLoop)"
                                />
                                <text
                                  x={pa.x}
                                  y={pa.y - 33}
                                  textAnchor="middle"
                                  fontSize="9"
                                  fontFamily="monospace"
                                  fill="#6ee7b7"
                                >
                                  Resp({a},{a})
                                </text>
                              </g>
                            );
                          }
                          return (
                            <line
                              key={`edge-${a}-${b}`}
                              x1={pa.x}
                              y1={pa.y}
                              x2={pb.x}
                              y2={pb.y}
                              stroke="#38bdf8"
                              strokeOpacity="0.7"
                              strokeWidth="1.4"
                              markerEnd="url(#arrowG)"
                            />
                          );
                        })}
                        {graphNodes.map((sym) => {
                          const p = pos.get(sym)!;
                          const colorIdx = symToOrbitColor.get(sym) ?? 4;
                          const hex = ORBIT_COLORS[colorIdx % ORBIT_COLORS.length].hex;
                          const cellForSym = cnsRef.current.getCellForSymbol(sym);
                          const isHov = cellForSym !== null && hoveredCell === cellForSym;
                          return (
                            <g
                              key={sym}
                              className="cursor-pointer"
                              onMouseEnter={() => {
                                if (cellForSym !== null) setHoveredCell(cellForSym);
                                setHoveredFineSym(sym);
                              }}
                              onMouseLeave={() => {
                                setHoveredCell(null);
                                setHoveredFineSym(null);
                              }}
                            >
                              <circle
                                cx={p.x}
                                cy={p.y}
                                r={isHov ? 14 : sym.length > 4 ? 13 : 11}
                                fill="#0f172a"
                                stroke={isHov ? '#fbbf24' : hex}
                                strokeWidth={isHov ? 2.4 : 1.7}
                              />
                              <text
                                x={p.x}
                                y={p.y + 3}
                                textAnchor="middle"
                                fontSize={sym.length > 4 ? '6.5' : '8.5'}
                                fontFamily="monospace"
                                fill="#f1f5f9"
                                fontWeight="600"
                              >
                                {sym === c0Sym ? 'c0' : sym}
                              </text>
                            </g>
                          );
                        })}
                      </>
                    );
                  })()
                )}
              </svg>
            </div>

            {/* Compact Robinson Diagram atoms strip */}
            {respTable.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                <span className="text-[10px] font-mono text-slate-500 mr-1">
                  {lang === 'ru' ? 'Диаграмма Робинсона:' : 'Robinson Diagram:'}
                </span>
                {respTable.slice(-10).map(([a, b]) => (
                  <span
                    key={`${a}-${b}`}
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                      a === b
                        ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                        : 'bg-slate-900 border-slate-800 text-slate-300'
                    }`}
                  >
                    Resp({a},{b})
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Signature Evolution + Instant Step Insight + Emergent Formulas + Reasoning Log */}
          <section className="rounded-xl border border-slate-800 bg-[#0f1624] p-3.5 flex flex-col gap-3 flex-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              {lang === 'ru'
                ? '4. Эволюция сигнатуры Σ_t и открытая теория T_t'
                : '4. Signature Evolution Σ_t & Discovered Theory T_t'}
            </h2>

            {/* Instant human-readable explanation of what the LAST click taught the agent */}
            {lastInsight ? (
              <div className="text-xs text-cyan-100 bg-cyan-950/35 border border-cyan-500/40 rounded-lg px-3 py-2 leading-relaxed">
                {lastInsight}
              </div>
            ) : null}

            <div className="text-xs text-slate-200 bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2 font-mono">
              {demRef.current.getSummary(lang)}
            </div>

            {/* Signature timeline */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {sigStages.map((s) => (
                <div
                  key={s.step}
                  className={`shrink-0 px-2.5 py-1.5 rounded-md border text-[10px] font-mono ${
                    s.event.startsWith('Reduct')
                      ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                      : s.event.startsWith('SPLIT')
                      ? 'bg-amber-950/40 border-amber-500/50 text-amber-200'
                      : 'bg-slate-950 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="font-semibold text-cyan-300">
                    Σ_{s.step} (t={s.tick}) · |Aut|={s.autLabel}
                  </div>
                  <div className="text-slate-300">{s.event}</div>
                  <div className="text-slate-500 mt-0.5">{`{${s.symbols.join(', ')}}`}</div>
                </div>
              ))}
            </div>

            {/* Emergent hypotheses */}
            <div className="space-y-1.5">
              {hypotheses.length === 0 ? (
                <div className="text-xs text-slate-500 italic px-1">
                  {lang === 'ru'
                    ? 'Гипотез пока нет — они родятся автоматически, как только в диаграмме замкнется первая цепочка f(f(a))=a или f⁴(a)=a.'
                    : 'No hypotheses yet — they will emerge automatically as soon as a path closure f(f(a))=a or f⁴(a)=a occurs.'}
                </div>
              ) : (
                hypotheses.map((h) => {
                  const badge =
                    h.status === 'accepted'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : h.status === 'testing'
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      : 'bg-rose-500/20 text-rose-300 border-rose-500/40';
                  return (
                    <div key={h.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-cyan-300 font-semibold">{h.formula}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-mono ${badge}`}>
                          {h.status} ({h.evidenceCount})
                        </span>
                      </div>
                      <div className="text-slate-300 mt-1">{lang === 'ru' ? h.descRu : h.descEn}</div>
                      {h.counterExample && (
                        <div className="text-[11px] font-mono text-rose-300 mt-1">
                          {lang === 'ru' ? 'Контрпример:' : 'Counterexample:'} {h.counterExample}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Agent reasoning log */}
            {thoughts.length > 0 && (
              <div className="border-t border-slate-800 pt-2 space-y-1 max-h-36 overflow-y-auto pr-1">
                {thoughts.map((th, i) => (
                  <div key={i} className="text-[11px] text-slate-300 flex gap-2">
                    <span className="font-mono text-slate-500 shrink-0">#{th.tick}</span>
                    <span>{th.text}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
