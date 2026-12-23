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
            body: 'Внешний мир подчиняется строгим математическим законам (геометрия плоскости, проективная прямая ℂℙ¹ с гармоническим четверным отношением и группой Клейна V₄, вращения тетраэдра A₄, лупа порядка 8, конечные кольца и поля, Z против Q и смешанный канал ⟨Z; R⟩, астрономическая орбита звезды S2 у черной дыры Sgr A*), но «мануал потерян». Робот не получает ни координат, ни имен операций — он восстанавливает формальную теорию мира по сырым откликам датчика.',
          },
          {
            title: '2. Режим I (банк теорий) и Режим II (синтез вне банка)',
            body: 'Режим I упаковывает функциональный поток схемными аксиомами из нейтральной библиотеки (кольца, поля, группы, RCF). Режим II включается автоматически, когда канал нефункционален или не укладывается в банк: на смешанном канале ⟨Z; R⟩ он конструктивно исполняет схему расщепления и получает ⊕_inv и ⊗_inv, на ℂℙ¹ перебирает термы глубины ≤ 2 и находит короткие тождества H(a,b,c) (из которых Lean 4 выводит инвариантность группы Клейна V₄), а на неассоциативной лупе порядка 8 тем же перебором находит короткие тождества показателя 2.',
          },
          {
            title: '3. Внешний мир и единый датчик w_t',
            body: 'Размерность кадра w_t зависит от геометрии сенсора: для проективной прямой ℂℙ¹ — 4 слота по 4 бита + 1 шумовой бит поляризации (17 бит, шумовой бит удаляется редуктом); для плоскости ℝ² — два бинарных кадра 5×5 (50 бит); для тетраэдра A₄ — 3 слота по 8 бит (4 вершины × 2 бита = 24 бита без потери деталей); для алгебраических структур — конечное битовое окно. Никакого второго сжимающего датчика нет.',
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
            title: '6. Обозначения ⊕, ⊗, H, R и слепой вывод сигнатуры',
            body: 'Агент НЕ знает заранее, что мир содержит сложение, умножение или геометрию. Процедура inferLayout вслепую выводит разбиение кадра (c, k, L, e) по детерминизму, перекрытию множеств и эху команды u_t: на тетраэдре A₄ символ ⊕ означает некоммутативную композицию вращений, на ℂℙ¹ символ H — тернарный оператор гармонической четверки (a,b;c,d)=−1, а на ⟨Z; R⟩ неразделенный канал R(x,y,z) запускает Режим II и расщепляется на ⊕_inv и ⊗_inv.',
          },
          {
            title: '7. Открытая теория и вероятностное доверие',
            body: 'После накопления 6 уникальных фактов гипотезы из нейтральной библиотеки проверяются на наблюдениях. Доверие растет по правилу Лапласа P = 1 − 1/(n+1) и падает до 0% при первом контрпримере. Универсальные законы принимаются практикой после 10 проверок без опровержений; экзистенциальные формулы (например, делители нуля или некоммутативность) подтверждаются только явным свидетелем и никогда — отсутствием примеров.',
          },
          {
            title: '8. Как работает отсев гипотез Lean 4 на статическом сайте',
            body: 'На бесплатном Vercel нет ни Python, ни сервера Lean 4: прямо в браузере работают быстрые детерминированные правила логического отсева на TypeScript, которые мгновенно отсекают следствия (T ⊢ φ) и противоречия (T ⊢ ¬φ) до запуска опытов. Каждое такое правило предварительно доказано без sorry и проверено настоящим компилятором Lean 4.36.0 в автотестах репозитория. В окне «Открытая теория» можно посмотреть сертификат доказательств (.lean). Отдельный «Справочник теорий» сопоставляет открытые формулы с классическими теориями.',
          },
          {
            title: '9. Чем это отличается от дерева решений?',
            body: 'Дерево решений можно считать вырожденным частным случаем: оно строит бескванторное разбиение пространства по унарным порогам, что похоже на расщепление узла при противоречии в данных. Но теоретико-модельный агент идет дальше: он восстанавливает многоместные отношения и тождества, использует кванторы для выделения констант (dcl(∅)) и новых сортов (M^eq), управляет решеткой сигнатур через группу автоморфизмов Aut(M) (экспансия и обратимый редукт) и ставит активные эксперименты для различения неэквивалентных моделей одной диаграммы (Z против Q).',
          },
        ]
      : [
          {
            title: '1. Core Idea: "The Lost Manual"',
            body: 'The external world obeys strict mathematical laws (plane geometry, complex projective line ℂℙ¹ with harmonic cross-ratio and Klein four-group V₄, tetrahedron rotations A₄, order-8 non-associative loop, finite rings and fields, Z vs Q and mixed ⟨Z; R⟩, star S2 orbiting Sgr A*), but the manual is lost. The robot receives neither coordinates nor operation names — it reconstructs a formal theory from raw sensor responses.',
          },
          {
            title: '2. Mode I (Theory Bank) & Mode II (Invention Outside Bank)',
            body: 'Mode I packs functional streams using neutral axiom schemas (rings, fields, groups, RCF). Mode II triggers automatically when a channel is non-functional or falls outside the bank: on mixed ⟨Z; R⟩ it constructively executes the splitting scheme and obtains ⊕_inv and ⊗_inv, on ℂℙ¹ it enumerates terms of depth ≤ 2 and finds short identities of H(a,b,c) (from which Lean 4 derives Klein V₄ invariance), and on Loop₈ the same search finds short exponent-2 identities.',
          },
          {
            title: '3. External World & Single Detector w_t',
            body: 'Frame width depends on sensor geometry: Projective ℂℙ¹ uses 4 slots × 4 bits + 1 polarization noise bit (17 bits, noise bit dropped by reduct); Plane ℝ² uses two binary 5×5 frames (50 bits); Tetrahedron A₄ uses 3 slots × 8 bits (4 vertices × 2 bits = 24 bits, lossless); algebraic worlds use a finite bit window. There is no secondary compressing sensor.',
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
            title: '6. Notation ⊕, ⊗, H, R & Blind Signature Discovery',
            body: 'The agent does NOT know beforehand whether a world contains arithmetic or geometry. inferLayout blindly infers frame layout (c, k, L, e) from determinism, slot overlap, and motor echo: on A₄, ⊕ is non-commutative rotation composition; on ℂℙ¹, H is the ternary harmonic fourth-point operator (a,b;c,d)=−1; on ⟨Z; R⟩, the non-functional relation R(x,y,z) activates Mode II and splits into ⊕_inv and ⊗_inv.',
          },
          {
            title: '7. Discovered Theory & Probabilistic Confidence',
            body: 'After 6 unique facts, hypotheses from the domain-agnostic library are tested. Confidence follows P = 1 − 1/(n+1) and drops to 0% on a counterexample. Universal laws confirm after 10 unrefuted trials; existential formulas (such as zero divisors or non-commutativity) confirm ONLY upon finding an explicit witness — never from lack of witnesses.',
          },
          {
            title: '8. How Lean 4 Deductive Pruning Runs on a Static Website',
            body: 'Static Vercel hosting has no Python or Lean 4 server: the browser executes fast deterministic TypeScript pruning rules directly, eliminating consequences (T ⊢ φ) and contradictions (T ⊢ ¬φ) with zero wasted trials. Every rule is formally proved with zero sorry and checked by the real Lean 4.36.0 compiler in the repository test suite. Inside "Discovered Theory", you can inspect the .lean proof certificate. The separate "Theory Encyclopedia" matches confirmed formulas against classical theories.',
          },
          {
            title: '9. How Does This Differ from a Decision Tree?',
            body: 'A decision tree can be viewed as a degenerate special case: it constructs a quantifier-free partition using unary thresholds, which resembles splitting a cluster when observations disagree. A model-theoretic agent goes further: it recovers multi-place relations and identities, uses quantifiers to isolate definable constants (dcl(∅)) and new sorts (M^eq), navigates the signature lattice via the automorphism group Aut(M) (expansion and reversible reduct), and runs active experiments to separate elementarily inequivalent models of the same finite diagram (Z vs Q).',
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
