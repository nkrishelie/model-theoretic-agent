import React from 'react';
import { HelpCircle, X } from 'lucide-react';
import { Language } from '../engine/types';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
}

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose, lang }) => {
  if (!open) return null;

  const sections =
    lang === 'ru'
      ? [
          {
            title: '1. Идея стенда: «Утраченная документация»',
            body: 'Внешний мир подчиняется строгим математическим законам (геометрия плоскости, комната со шлюзом, вращения тетраэдра A₄, конечные кольца и поля, Z против Q, астрономическая орбита звезды S2 у черной дыры Sgr A*), но «мануал потерян». Робот не получает ни координат, ни имен операций — он восстанавливает формальную теорию мира по сырым откликам датчика.',
          },
          {
            title: '2. Пятиэтапный конвейер сигнала (один датчик)',
            body: '1. Моторика ЦНС (u_t) → 2. Внешний мир (реакция среды) → 3. Единый датчик w_t (дискретный битовый кадр D бит или матрица ПЗС) → 4. Память и Диаграмма Робинсона → 5. Открытая теория и проверка гипотез → обратная связь u_{t+1}. Никакого второго сжимающего датчика нет.',
          },
          {
            title: '3. Внешний мир и сырой датчик w_t',
            body: 'Размерность кадра w_t зависит от геометрии сенсора: для плоскости ℝ² — два бинарных кадра 5×5 (вход и выход: 2 × 25 = 50 бит); для комнаты [0,1]² — 3 бита команды + два кадра сетки 4×4 (2 × 16 = 32 бита) + 4 бита состояния двери/чашки + 1 шумовой бит лампы = 40 бит; для тетраэдра A₄ — 3 слота по 8 бит (4 вершины × 2 бита = 24 бита без потери деталей); для алгебраических структур — конечное битовое окно.',
          },
          {
            title: '4. Пассивный астрономический телескоп (9 / 25 / 100 пикс.)',
            body: 'В картридже орбит и астрономии у робота нет приводов — он пассивно снимает 16-битное гауссово изображение на матрицу ПЗС 3×3 (9 пикс.), 5×5 (25 пикс.) или 10×10 (100 пикс.) и напрямую вычисляет субпиксельный центроид без сжатия в 10 бит. На 9 пикселях точности не хватает, а на 100 пикселях открываются 1-й и 2-й законы Кеплера. Коэффициенты коники Ax²+Bxy+Cy²+Dx+Ey+F=0 выводятся в нормированных координатах матрицы [-1, 1]² с точностью до ненулевого масштабного множителя.',
          },
          {
            title: '5. Режим «Глаз Бога» и названия действий',
            body: 'Кнопка «Глаз Бога» в верхней строке включает подсказки для наблюдателя: подсвечивает истинные имена команд, элементов и законов мира (сам слепой агент их не видит). На панели «Физика» и в журнале также отображается физическое название выполненного действия.',
          },
          {
            title: '6. Обозначения ⊕, ⊗ и слепой вывод сигнатуры',
            body: 'Агент НЕ знает заранее, что мир содержит сложение или умножение. Увидев в потоке битов 3 равных слота (вход₁, вход₂, выход), он вводит нейтральные синтаксические значки ⊕ для первого бинарного канала F₁ и ⊗ для второго F₂. Так, на тетраэдре A₄ символ ⊕ означает некоммутативную композицию вращений, а не числовое сложение. В комнате [0,1]² после редукта шумового бита лампы 3-местное отношение R_T(s,u,s\') становится функциональным и порождает определимую функцию перехода δ(s,u).',
          },
          {
            title: '7. Открытая теория и вероятностное доверие',
            body: 'После накопления 6 уникальных фактов гипотезы из нейтральной библиотеки проверяются на наблюдениях. Доверие растет по правилу Лапласа P = 1 − 1/(n+1) и падает до 0% при первом контрпримере. Универсальные законы принимаются практикой после 10 проверок без опровержений; экзистенциальные формулы (например, делители нуля или некоммутативность) подтверждаются только явным свидетелем и никогда — отсутствием примеров.',
          },
          {
            title: '8. Как работает отсев гипотез Lean 4 на статическом сайте',
            body: 'На бесплатном Vercel нет ни Python, ни сервера Lean 4: прямо в браузере работают быстрые детерминированные правила логического отсева на TypeScript, которые мгновенно отсекают следствия (T ⊢ φ) и противоречия (T ⊢ ¬φ) до запуска опытов. Каждое такое правило предварительно доказано без sorry и проверено настоящим компилятором Lean 4.36.0 в автотестах репозитория. В окне «Открытая теория» можно посмотреть сертификат доказательств (.lean). Отдельный «Справочник теорий» сопоставляет открытые формулы с классическими теориями.',
          },
        ]
      : [
          {
            title: '1. Core Idea: "The Lost Manual"',
            body: 'The external world obeys strict mathematical laws (plane geometry, room with gate, tetrahedron rotations A₄, finite rings and fields, Z vs Q, star S2 orbiting Sgr A*), but the manual is lost. The robot receives neither coordinates nor operation names — it reconstructs a formal theory from raw sensor responses.',
          },
          {
            title: '2. Five-Stage Signal Pipeline (Single Detector)',
            body: '1. CNS Motor (u_t) → 2. External World (environment response) → 3. Single Detector w_t (D-bit binary frame or CCD matrix) → 4. Memory & Robinson Diagram → 5. Discovered Theory & hypothesis testing → feedback u_{t+1}. There is no secondary compressing sensor.',
          },
          {
            title: '3. External World & Raw Detector w_t',
            body: 'Frame width depends on sensor geometry: Plane ℝ² uses two binary 5×5 frames (input and output: 2 × 25 = 50 bits); Room [0,1]² uses 3 command bits + two 4×4 grid frames (2 × 16 = 32 bits) + 4 door/cup state bits + 1 blinking lamp bit = 40 bits; Tetrahedron A₄ uses 3 slots × 8 bits (4 vertices × 2 bits = 24 bits, lossless); algebraic worlds use a finite bit window.',
          },
          {
            title: '4. Passive Astronomical CCD Telescope (9 / 25 / 100 px)',
            body: 'In the orbital cartridge the robot has no actuators: it passively records a 16-bit Gaussian PSF image onto a 3×3 (9 px), 5×5 (25 px), or 10×10 (100 px) CCD array and computes the sub-pixel centroid directly (NO 10-bit PCA squeeze). 9 px fails Kepler, while 100 px recovers both Kepler laws. Conic coefficients Ax²+Bxy+Cy²+Dx+Ey+F=0 are expressed in normalized focal-plane coordinates [-1, 1]² up to a nonzero scalar factor.',
          },
          {
            title: '5. "God\'s Eye" Mode & Physical Action Labels',
            body: '"God\'s Eye" in the top bar turns on observer hints showing true command names, elements, and hidden world laws (the blind agent never sees them). The Physics panel and journal also show the physical name of each executed action.',
          },
          {
            title: '6. Notation ⊕, ⊗ & Blind Signature Discovery',
            body: 'The agent does NOT know beforehand that a world has addition or multiplication. When it infers 3 equal-width slots (in₁, in₂, out), it assigns neutral syntactic symbols ⊕ and ⊗ to binary channels F₁ and F₂. On Tetrahedron A₄, ⊕ stands for non-commutative rotation composition, not numeric addition. In Room [0,1]², after reduct drops the blinking lamp bit, the 3-ary relation R_T(s,u,s\') becomes functional and defines δ(s,u).',
          },
          {
            title: '7. Discovered Theory & Probabilistic Confidence',
            body: 'After 6 unique facts, hypotheses from the domain-agnostic library are tested. Confidence follows P = 1 − 1/(n+1) and drops to 0% on a counterexample. Universal laws confirm after 10 unrefuted trials; existential formulas (such as zero divisors or non-commutativity) confirm ONLY upon finding an explicit witness — never from lack of witnesses.',
          },
          {
            title: '8. How Lean 4 Deductive Pruning Runs on a Static Website',
            body: 'Static Vercel hosting has no Python or Lean 4 server: the browser executes fast deterministic TypeScript pruning rules directly, eliminating consequences (T ⊢ φ) and contradictions (T ⊢ ¬φ) with zero wasted trials. Every rule is formally proved with zero sorry and checked by the real Lean 4.36.0 compiler in the repository test suite. Inside "Discovered Theory", you can inspect the .lean proof certificate. The separate "Theory Encyclopedia" matches confirmed formulas against classical theories.',
          },
        ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#0c1220] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 shrink-0">
          <h3 className="text-sm font-semibold text-cyan-200 flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-cyan-400" />
            {lang === 'ru'
              ? 'О программе: теоретико-модельный агент'
              : 'About: Model-Theoretic Agent'}
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-0.5 rounded"
            aria-label={lang === 'ru' ? 'Закрыть' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto text-xs leading-relaxed">
          {sections.map((s) => (
            <div key={s.title} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <div className="font-semibold text-cyan-300 mb-1">{s.title}</div>
              <div className="text-slate-300">{s.body}</div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-800 bg-[#0f1624] shrink-0">
          <a
            href="https://mathem.at"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-mono text-cyan-300 hover:text-cyan-200 underline decoration-dotted"
          >
            © mathem.at
          </a>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-md bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white"
          >
            {lang === 'ru' ? 'Понятно' : 'Got it'}
          </button>
        </div>
      </div>
    </div>
  );
};
