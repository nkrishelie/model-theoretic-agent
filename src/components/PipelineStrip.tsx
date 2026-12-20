import React from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { Language } from '../engine/types';
import { UniversalSnapshot } from '../engine/universal/types';
import { RichTooltip } from './RichTooltip';

interface PipelineStripProps {
  lang: Language;
  snap: UniversalSnapshot;
  onOpenTheory?: () => void;
}

export const PipelineStrip: React.FC<PipelineStripProps> = ({ lang, snap, onOpenTheory }) => {
  const pkt = snap.lastPacket;
  const phaseLabels: Record<string, { ru: string; en: string; color: string }> = {
    accumulating: { ru: '1. Накопление фактов', en: '1. Accumulating', color: 'text-slate-300' },
    packing: { ru: '2. Упаковка в Σ_t', en: '2. Packing Σ_t', color: 'text-indigo-300' },
    testing: { ru: '3. Тест формул', en: '3. Testing axioms', color: 'text-cyan-300' },
    confirmed: { ru: '4. Принято практикой', en: '4. Confirmed', color: 'text-emerald-300' },
  };
  const ph = phaseLabels[snap.phase] ?? phaseLabels.accumulating;

  const nodes = [
    {
      num: '1',
      title: snap.isPassive
        ? lang === 'ru'
          ? 'Пассивный буфер'
          : 'Passive Buffer'
        : lang === 'ru'
        ? 'Моторика ЦНС'
        : 'CNS Motor',
      val: snap.isPassive
        ? lang === 'ru'
          ? 'w_{t−1} → w_t'
          : 'w_{t−1} → w_t'
        : pkt
        ? `u_t = ${pkt.motorBits}`
        : 'u_t = —',
      accent: 'border-blue-500/45 bg-blue-950/30 text-blue-200',
      tipTitle: snap.isPassive
        ? lang === 'ru'
          ? 'Шаг 1: Пассивная буферизация кадров (движений нет)'
          : 'Stage 1: Passive Frame Buffer (motionless)'
        : lang === 'ru'
        ? 'Шаг 1: Моторный импульс (ЦНС → Реальность)'
        : 'Stage 1: Motor Command (CNS → World)',
      tipFormula: snap.isPassive ? 'w_{t-1} → w_t' : pkt ? `u_t = ${pkt.motorBits}` : undefined,
      tipBody: pkt
        ? lang === 'ru'
          ? snap.isPassive
            ? pkt.motorReasonRu
            : `ЦНС отправляет в мир битовый вектор действия u_t. Причина выбора: ${pkt.motorReasonRu}.`
          : snap.isPassive
          ? pkt.motorReasonEn
          : `CNS emits binary action u_t to the world. Reason: ${pkt.motorReasonEn}.`
        : lang === 'ru'
        ? 'На каждом такте агент либо отправляет команду u_t, либо буферизует входящий кадр неба.'
        : 'Each tick the agent either sends command u_t or buffers an incoming sky frame.',
    },
    {
      num: '2',
      title: lang === 'ru' ? 'Внешний мир' : 'Physical World',
      val: lang === 'ru' ? `Реакция #${snap.tick}` : `Response #${snap.tick}`,
      accent: 'border-cyan-500/45 bg-cyan-950/30 text-cyan-200',
      tipTitle: lang === 'ru' ? 'Шаг 2: Физическая модель (Черный ящик)' : 'Stage 2: External Structure (Black Box)',
      tipBody:
        lang === 'ru'
          ? 'Скрытая внешняя структура вычисляет физический отклик на действие u_t. Она не передает агенту ни имен операций, ни аксиом.'
          : 'The hidden external structure reacts physically to u_t without sending operation names or axioms.',
    },
    {
      num: '3',
      title: snap.isPassive && snap.detectorGrid
        ? lang === 'ru'
          ? 'ПЗС-детектор'
          : 'CCD Detector'
        : lang === 'ru'
        ? 'Датчик w_t'
        : 'Detector w_t',
      val: snap.isPassive && snap.detectorGrid
        ? `${snap.detectorGrid.size}×${snap.detectorGrid.size} (${snap.pca.rawDim} пикс.)`
        : `${snap.pca.rawDim}b ПЗС/окно`,
      accent: 'border-indigo-500/45 bg-indigo-950/30 text-indigo-200',
      tipTitle: snap.isPassive && snap.detectorGrid
        ? lang === 'ru'
          ? 'Шаг 3: Прямая матрица детектора робота'
          : 'Stage 3: Direct Robot CCD Detector'
        : lang === 'ru'
        ? 'Шаг 3: Попадание отклика на бинарный детектор'
        : 'Stage 3: Binary Detector Signal w_t',
      tipFormula: snap.isPassive && snap.detectorGrid
        ? `${snap.detectorGrid.size}×${snap.detectorGrid.size} = ${snap.pca.rawDim} px (16-bit ADU)`
        : pkt
        ? `w_t ∈ {0,1}^${pkt.rawDim}: [${pkt.rawPreview.slice(0, 6).join('')}${pkt.rawDim > 6 ? '…' : ''}]`
        : undefined,
      tipBody: snap.isPassive && snap.detectorGrid
        ? lang === 'ru'
          ? 'Континуальный свет из ℝ² фиксируется 16-битными пикселями матрицы ПЗС напрямую — это и есть конечный детектор робота.'
          : 'Continuous light from ℝ² is recorded directly on 16-bit CCD pixels — this is the robot detector itself.'
        : lang === 'ru'
        ? 'Физический датчик (ПЗС-матрица или битовое окно) огрубляет отклик мира в бинарный кадр w_t ∈ {0,1}^D и передает его в нейрокодек ЦНС.'
        : 'The binary detector (CCD matrix or bit window) coarsens the world response into w_t ∈ {0,1}^D for the CNS codec.',
    },
    {
      num: '4',
      title: snap.isPassive && snap.detectorGrid
        ? lang === 'ru'
          ? 'Центроид ПЗС'
          : 'CCD Centroid'
        : lang === 'ru'
        ? 'Сжатие PCA → 10б'
        : 'PCA → 10 bits',
      val: snap.isPassive && snap.detectorGrid
        ? `(${snap.detectorGrid.centroid[0].toFixed(2)}, ${snap.detectorGrid.centroid[1].toFixed(2)})`
        : pkt
        ? `${pkt.pcaBits.join('')}`
        : '0000000000',
      accent: 'border-violet-500/45 bg-violet-950/30 text-violet-200',
      tipTitle: snap.isPassive && snap.detectorGrid
        ? lang === 'ru'
          ? 'Шаг 4: Субпиксельный центроид без сжатия в 10 бит'
          : 'Stage 4: Direct Sub-pixel Centroid (no 10-bit squeeze)'
        : lang === 'ru'
        ? 'Шаг 4: Сжатие информации (Датчик → ЦНС)'
        : 'Stage 4: PCA Compression (Detector → CNS)',
      tipFormula: snap.isPassive && snap.detectorGrid
        ? `(x̂, ŷ) = (${snap.detectorGrid.centroid[0].toFixed(3)}, ${snap.detectorGrid.centroid[1].toFixed(3)})`
        : pkt
        ? `z_t = ${pkt.pcaBits.join('')} (${Math.round(pkt.explainedVar10 * 100)}% var)`
        : undefined,
      tipBody: snap.isPassive && snap.detectorGrid
        ? lang === 'ru'
          ? 'Координаты центра пятна (x̂, ŷ) вычисляются прямо по яркостям всех пикселей матрицы ПЗС без потери информации в 10-битном горлышке.'
          : 'Spot center (x̂, ŷ) is computed directly from all CCD pixel intensities without any 10-bit bottleneck.'
        : lang === 'ru'
        ? 'Кодек выделяет 10 главных компонент (Jacobi PCA) и квантует их в 10-битный вектор z_t. При коллизиях включает оптику уточнения.'
        : 'Codec extracts top-10 principal components (Jacobi PCA) into a 10-bit code z_t. Enables optics on collisions.',
    },
    {
      num: '5',
      title: lang === 'ru' ? 'Память (Диаграмма)' : 'Memory (Diagram)',
      val: pkt ? pkt.symbolicFact : `Фактов: ${snap.factsCollected}`,
      accent: 'border-amber-500/45 bg-amber-950/30 text-amber-200',
      tipTitle: lang === 'ru' ? 'Шаг 5: Запись первичного предиката и Диаграмма Робинсона' : 'Stage 5: Primary Relation & Robinson Diagram',
      tipFormula: pkt ? `${pkt.primaryAtomBits} ⇒ ${pkt.symbolicFact}` : undefined,
      tipBody:
        lang === 'ru'
          ? 'В память записывается битовая пара «отправил u_t / получил z_t» (первичный бинарный предикат P₀) и граф фактов Диаграммы Робинсона.'
          : 'Stores the sent/received bit pair P₀(u_t, z_t) and adds the symbolic atom to the Robinson Diagram.',
    },
    {
      num: '6',
      title: lang === 'ru' ? 'Открытая теория' : 'Discovered Theory',
      val: snap.recognizedTheory
        ? lang === 'ru'
          ? snap.recognizedTheory.shortRu
          : snap.recognizedTheory.shortEn
        : lang === 'ru'
        ? ph.ru
        : ph.en,
      accent: snap.recognizedTheory
        ? 'border-red-400/70 bg-red-950/40 text-red-100'
        : 'border-emerald-500/45 bg-emerald-950/30 text-emerald-200',
      tipTitle: lang === 'ru' ? 'Шаг 6: Упаковка в теорию, проверка и обратная связь' : 'Stage 6: Packing into Theory & Feedback Loop',
      tipFormula: `Σ_t = {${snap.signature.join(', ')}}`,
      tipBody:
        lang === 'ru'
          ? `После накопления ${snap.factsRequiredForPacking} фактов факты упаковываются в сигнатуру Σ_t. Каждая аксиома набирает вероятностное доверие P=1−1/(n+1) и принимается практикой после ${snap.confirmTarget} проверок без опровержения.`
          : `After ${snap.factsRequiredForPacking} facts, observations pack into Σ_t. Axioms build confidence P=1−1/(n+1) and are confirmed after ${snap.confirmTarget} unrefuted trials.`,
    },
  ];

  const arrowTips = [
    lang === 'ru' ? 'Поток: ЦНС → Физический мир (отправка моторного импульса u_t)' : 'Flow: CNS → World (motor impulse u_t)',
    lang === 'ru' ? 'Поток: Физический мир → Датчик (физический отклик среды w_t)' : 'Flow: World → Detector (physical response w_t)',
    lang === 'ru' ? 'Поток: Датчик → Кодек ЦНС (сжатие w_t в 10 главных компонент)' : 'Flow: Detector → CNS (PCA 10-bit compression)',
    lang === 'ru' ? 'Поток: Кодек ЦНС → Память (регистрация пары u_t / z_t в диаграмме)' : 'Flow: CNS → Memory (storing u_t / z_t pair)',
    lang === 'ru' ? 'Поток: Память → Демиург (упаковка ≥6 фактов в сигнатуру Σ_t и аксиомы)' : 'Flow: Memory → Demiurge (packing ≥6 facts into Σ_t and axioms)',
  ];

  return (
    <div className="border-b border-slate-800/90 bg-[#0a101e] px-3 py-1.5 flex items-center justify-between gap-1 overflow-x-auto shrink-0">
      <div className="flex items-center gap-1 min-w-max">
        {nodes.map((n, idx) => (
          <React.Fragment key={n.num}>
            <RichTooltip title={n.tipTitle} body={n.tipBody} formula={n.tipFormula}>
              <div
                onClick={n.num === '6' && onOpenTheory ? onOpenTheory : undefined}
                className={`rounded-md border px-2 py-1 flex flex-col leading-tight transition hover:brightness-125 ${n.accent} ${
                  n.num === '6' && onOpenTheory
                    ? 'cursor-pointer ring-1 ring-emerald-400/30'
                    : 'cursor-help'
                }`}
              >
                <span className="text-[9px] uppercase tracking-wider opacity-80 font-semibold">
                  {n.num}. {n.title}
                </span>
                <span className="text-[10px] font-mono font-semibold max-w-[140px] truncate">
                  {n.val}
                </span>
              </div>
            </RichTooltip>
            {idx < nodes.length - 1 && (
              <RichTooltip
                title={lang === 'ru' ? 'Направленный поток информации' : 'Directed Information Flow'}
                body={arrowTips[idx]}
              >
                <div className="px-0.5 text-cyan-400/80 hover:text-cyan-200 cursor-help flex items-center">
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </RichTooltip>
            )}
          </React.Fragment>
        ))}

        {/* Closing feedback loop arrow back to Motor */}
        <RichTooltip
          title={lang === 'ru' ? 'Замыкание контура (Теория → Моторика)' : 'Feedback Loop (Theory → Motor)'}
          body={
            lang === 'ru'
              ? 'Неподтвержденные гипотезы открытой теории порождают следующий целенаправленный моторный импульс u_{t+1} для активной проверки.'
              : 'Unconfirmed hypotheses of the discovered theory drive the next targeted motor command u_{t+1}.'
          }
        >
          <div className="ml-1 flex items-center gap-1 px-2 py-1 rounded border border-slate-700/80 bg-slate-900/70 text-[10px] font-mono text-cyan-300 cursor-help">
            <RotateCcw className="w-3 h-3" />
            <span>{lang === 'ru' ? 'u_{t+1}' : 'u_{t+1}'}</span>
          </div>
        </RichTooltip>
      </div>
    </div>
  );
};
