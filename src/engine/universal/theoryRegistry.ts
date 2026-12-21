import { RecognizedTheoryMatch, TheoryAxiomState } from './types';

export interface ClassicalAxiomEntry {
  anchorId: string;
  nameRu: string;
  nameEn: string;
  classicLatex: string;
  blindPatternRu: string;
  blindPatternEn: string;
  noteRu: string;
  noteEn: string;
}

export interface ClassicalTheoryEntry {
  id: string;
  titleRu: string;
  titleEn: string;
  branchRu: string;
  branchEn: string;
  summaryRu: string;
  summaryEn: string;
  axioms: ClassicalAxiomEntry[];
}

export const CLASSICAL_THEORY_CATALOG: ClassicalTheoryEntry[] = [
  {
    id: 'celestial_kepler',
    titleRu: 'Небесная механика: законы Кеплера',
    titleEn: 'Celestial Mechanics: Kepler Laws',
    branchRu: 'Физика · RCF',
    branchEn: 'Physics · RCF',
    summaryRu: 'Движение тела в центральном ньютоновском поле (звезда S2 у Sgr A*, планеты, астероиды).',
    summaryEn: 'Orbital motion in a central Newtonian field (star S2 at Sgr A*, planets, asteroids).',
    axioms: [
      {
        anchorId: 'reg_kepler_1',
        nameRu: '1-й закон Кеплера (закон эллипсов)',
        nameEn: 'Kepler 1st Law (Law of Ellipses)',
        classicLatex: '\\frac{x^2}{a^2} + \\frac{y^2}{b^2} = 1, \\quad e = \\sqrt{1 - \\frac{b^2}{a^2}} < 1',
        blindPatternRu: 'Замкнутая коника Ax² + Bxy + Cy² + Dx + Ey + F = 0 с B² − 4AC < 0',
        blindPatternEn: 'Closed conic Ax² + Bxy + Cy² + Dx + Ey + F = 0 with B² − 4AC < 0',
        noteRu: 'Сохраняется при линейной проекции Тиле — Иннеса на картинную плоскость неба.',
        noteEn: 'Preserved under Thiele-Innes linear projection onto the sky plane.',
      },
      {
        anchorId: 'reg_kepler_2',
        nameRu: '2-й закон Кеплера (закон площадей)',
        nameEn: 'Kepler 2nd Law (Equal Areas)',
        classicLatex: '\\frac{d\\mathbf{A}}{dt} = \\frac{1}{2}\\,\\mathbf{r} \\times \\dot{\\mathbf{r}} = \\frac{L}{2m} = \\mathrm{const}',
        blindPatternRu: '∃c_focus ∀t ((p_t − c) × (p_{t+1} − c) = const)',
        blindPatternEn: '∃c_focus ∀t ((p_t − c) × (p_{t+1} − c) = const)',
        noteRu: 'Позволяет локализовать невидимый гравитационный центр (например, черную дыру Sgr A*).',
        noteEn: 'Locates the invisible central body (e.g. black hole Sgr A*) without observing it directly.',
      },
    ],
  },
  {
    id: 'hyperbolic_dynamics',
    titleRu: 'Релятивистская / гиперболическая динамика',
    titleEn: 'Relativistic / Hyperbolic Dynamics',
    branchRu: 'Физика · СТО',
    branchEn: 'Physics · SR',
    summaryRu: 'Псевдоевклидова геометрия пространства-времени Минковского и преобразования Лоренца.',
    summaryEn: 'Minkowski spacetime pseudo-Euclidean geometry and Lorentz boosts.',
    axioms: [
      {
        anchorId: 'reg_hyperbola',
        nameRu: 'Инвариантный интервал (гипербола)',
        nameEn: 'Invariant Interval (Hyperbola)',
        classicLatex: 'c^2 t^2 - x^2 = s^2 = \\mathrm{const}',
        blindPatternRu: 'Незамкнутая коника с B² − 4AC > 0',
        blindPatternEn: 'Open conic with B² − 4AC > 0',
        noteRu: 'При равномерном шаге по быстроте сохраняет также площадь гиперболического сектора.',
        noteEn: 'Uniform rapidity steps also conserve hyperbolic sector area.',
      },
    ],
  },
  {
    id: 'vortex_hydrodynamics',
    titleRu: 'Вихревая гидродинамика Кирхгофа — Раута',
    titleEn: 'Kirchhoff-Routh Vortex Hydrodynamics',
    branchRu: 'Физика · RCF₄',
    branchEn: 'Physics · RCF₄',
    summaryRu: 'Движение точечного вихря вблизи жесткой угловой стенки (система с отраженными вихрями).',
    summaryEn: 'Point vortex motion near a rigid 90° corner (method of images).',
    axioms: [
      {
        anchorId: 'reg_quartic_stream',
        nameRu: 'Линия тока степени 4 (биквадрат)',
        nameEn: 'Degree-4 Quartic Streamline',
        classicLatex: '\\frac{1}{x^2} + \\frac{1}{y^2} = \\frac{1}{r_0^2} \\iff x^2 y^2 - r_0^2(x^2 + y^2) = 0',
        blindPatternRu: 'Симметричный биквадрат ax²y² + bx⁴ + cy⁴ + dx² + exy + fy² + g = 0',
        blindPatternEn: 'Symmetric quartic ax²y² + bx⁴ + cy⁴ + dx² + exy + fy² + g = 0',
        noteRu: 'Точный алгебраический инвариант выше степени коник; требует расширения Σ_{RCF,4}.',
        noteEn: 'Exact algebraic invariant beyond conics; requires Σ_{RCF,4} expansion.',
      },
    ],
  },
  {
    id: 'rational_eos',
    titleRu: 'Уравнения состояния реального газа',
    titleEn: 'Real-Gas Equations of State',
    branchRu: 'Термодинамика · RCF₄',
    branchEn: 'Thermodynamics · RCF₄',
    summaryRu: 'Нелинейная связь давления и объема на изотерме с учетом межмолекулярного притяжения.',
    summaryEn: 'Nonlinear pressure-volume isotherm accounting for intermolecular attraction.',
    axioms: [
      {
        anchorId: 'reg_vdw',
        nameRu: 'Изотерма Ван-дер-Ваальса',
        nameEn: 'Van der Waals Isotherm',
        classicLatex: '\\left(P + \\frac{a}{V^2}\\right)(V - b) = R T',
        blindPatternRu: 'Дробно-рациональная зависимость y·Q₃(x) + P₃(x) = 0',
        blindPatternEn: 'Rational curve y·Q₃(x) + P₃(x) = 0',
        noteRu: 'В координатах (V, P) является полиномом степени 4 с линейным вхождением P.',
        noteEn: 'Degree-4 polynomial in (V, P), linear in P.',
      },
    ],
  },
  {
    id: 'jet_dynamics',
    titleRu: 'Лагранжева механика и магнитный дрейф Лоренца',
    titleEn: 'Lagrangian Mechanics & Lorentz Drift',
    branchRu: 'Физика · 1-джет',
    branchEn: 'Physics · 1-Jet',
    summaryRu: 'Интегралы движения, зависящие от скорости (первой разности Δp_t = p_{t+1} − p_t).',
    summaryEn: 'Constants of motion involving velocity (first difference Δp_t = p_{t+1} − p_t).',
    axioms: [
      {
        anchorId: 'reg_jet_speed',
        nameRu: 'Сохранение кинетической энергии в магнитном поле',
        nameEn: 'Kinetic Energy Conservation in Magnetic Field',
        classicLatex: '\\frac{d}{dt}\\left(\\frac{1}{2} m \\|\\mathbf{v}\\|^2\\right) = q\\,\\mathbf{v}\\cdot(\\mathbf{v}\\times\\mathbf{B}) = 0',
        blindPatternRu: '∀t (‖Δp_t‖² = const) в расширении Σ_jet = Σ_RCF ∪ {Δ}',
        blindPatternEn: '∀t (‖Δp_t‖² = const) in expansion Σ_jet = Σ_RCF ∪ {Δ}',
        noteRu: 'Магнитная сила Лоренца перпендикулярна скорости и не совершает работы.',
        noteEn: 'The magnetic Lorentz force is orthogonal to velocity and performs zero work.',
      },
      {
        anchorId: 'reg_jet_noether',
        nameRu: 'Обобщенный канонический импульс Нетер',
        nameEn: 'Noether Canonical Momentum',
        classicLatex: 'p_y = m\\dot{y} + q A_y(x) = \\mathrm{const}',
        blindPatternRu: '∀t (Δy_t = P₂(x_t, y_t)) в 1-джете Σ_jet',
        blindPatternEn: '∀t (Δy_t = P₂(x_t, y_t)) in 1-jet Σ_jet',
        noteRu: 'Следует из трансляционной симметрии гамильтониана вдоль циклической координаты y.',
        noteEn: 'Follows from translational symmetry along cyclic coordinate y.',
      },
    ],
  },
  {
    id: 'analytic_rcf',
    titleRu: 'Полиномиальная кинематика и осцилляторы',
    titleEn: 'Polynomial Kinematics & Oscillators',
    branchRu: 'Механика · RCF / Σ_an',
    branchEn: 'Mechanics · RCF / Σ_an',
    summaryRu: 'Элементарные траектории и нелинейные интегралы энергии в o-минимальных расширениях.',
    summaryEn: 'Elementary trajectories and nonlinear energy integrals in o-minimal expansions.',
    axioms: [
      {
        anchorId: 'reg_parabola',
        nameRu: 'Баллистическая парабола Галилея',
        nameEn: 'Galilean Ballistic Parabola',
        classicLatex: 'y(x) = y_0 + \\frac{v_{0y}}{v_{0x}} x - \\frac{g}{2 v_{0x}^2} x^2',
        blindPatternRu: 'Явная полиномиальная зависимость y_t = P₂(x_t)',
        blindPatternEn: 'Explicit polynomial law y_t = P₂(x_t)',
        noteRu: 'Дедуктивно влечет неявное уравнение коники (теорема Lean 4 lean_poly_imp_implicit).',
        noteEn: 'Deductively implies the implicit conic equation (Lean 4 theorem lean_poly_imp_implicit).',
      },
      {
        anchorId: 'reg_line',
        nameRu: 'Прямолинейное движение по инерции',
        nameEn: 'Uniform Rectilinear Motion',
        classicLatex: '\\mathbf{n}\\cdot\\mathbf{r} + c = 0, \\quad \\mathbf{r}(t+\\Delta t) = \\mathbf{r}(t) + \\mathbf{v}\\Delta t',
        blindPatternRu: 'Линейный носитель и аффинный шаг p_{t+1} = p_t + b',
        blindPatternEn: 'Linear manifold and affine translation p_{t+1} = p_t + b',
        noteRu: 'Влечет постоянство шага и тривиальную площадь треугольников (отсекается Lean 4).',
        noteEn: 'Entails constant step speed and trivial triangle area (pruned by Lean 4).',
      },
      {
        anchorId: 'reg_pendulum_trig',
        nameRu: 'Интеграл энергии нелинейного маятника',
        nameEn: 'Nonlinear Pendulum Energy Integral',
        classicLatex: 'E = \\frac{1}{2}\\dot{\\theta}^2 - \\omega_0^2 \\cos\\theta = \\mathrm{const}',
        blindPatternRu: 'a x² + b y² + c cos(x) + d sin(x) + e = 0 в Σ_an = Σ_RCF ∪ {cos, sin}',
        blindPatternEn: 'a x² + b y² + c cos(x) + d sin(x) + e = 0 in Σ_an = Σ_RCF ∪ {cos, sin}',
        noteRu: 'На малых/средних углах аппроксимируется биквадратным разложением Тейлора 4-й степени.',
        noteEn: 'At moderate amplitudes, closely approximated by a degree-4 Taylor quartic.',
      },
    ],
  },
  {
    id: 'field_theory',
    titleRu: 'Аксиоматика коммутативного кольца и поля',
    titleEn: 'Commutative Ring & Field Axioms',
    branchRu: 'Алгебра',
    branchEn: 'Algebra',
    summaryRu: 'Классические первопорядковые аксиомы сложения, умножения, делимости и делителей нуля.',
    summaryEn: 'Classical first-order axioms of addition, multiplication, divisibility, and zero divisors.',
    axioms: [
      {
        anchorId: 'reg_abelian_add',
        nameRu: 'Абелева группа / коммутативный моноид (⊕)',
        nameEn: 'Abelian Group / Commutative Monoid (⊕)',
        classicLatex: '(a + b) + c = a + (b + c), \\quad a + b = b + a, \\quad a + 0 = a',
        blindPatternRu: 'Ассоциативность, коммутативность, сокращение и нейтральный c₀ ∈ dcl(∅)',
        blindPatternEn: 'Associativity, commutativity, cancellation, and neutral c₀ ∈ dcl(∅)',
        noteRu: 'Нейтральный элемент c₀ выделяется определимым замыканием без именования.',
        noteEn: 'Neutral element c₀ arises in definable closure dcl(∅) without external naming.',
      },
      {
        anchorId: 'reg_ring_dist',
        nameRu: 'Дистрибутивность (аксиома кольца)',
        nameEn: 'Distributivity (Ring Axiom)',
        classicLatex: 'a \\cdot (b + c) = a \\cdot b + a \\cdot c',
        blindPatternRu: '∀x,y,z (x ⊗ (y ⊕ z) = (x ⊗ y) ⊕ (x ⊗ z))',
        blindPatternEn: '∀x,y,z (x ⊗ (y ⊕ z) = (x ⊗ y) ⊕ (x ⊗ z))',
        noteRu: 'Вместе с сокращением и нейтральным c₀ дедуктивно доказывает ∀x (x ⊗ c₀ = c₀).',
        noteEn: 'Together with cancellation and neutral c₀, Lean 4 proves ∀x (x ⊗ c₀ = c₀).',
      },
      {
        anchorId: 'reg_field_inv',
        nameRu: 'Обратимость ненулевых элементов (аксиома поля)',
        nameEn: 'Multiplicative Inverses (Field Axiom)',
        classicLatex: '\\forall a \\neq 0\\;\\exists a^{-1}\\;(a \\cdot a^{-1} = 1)',
        blindPatternRu: '∀x (x ≠ c₀ → ∃y (x ⊗ y = c₁))',
        blindPatternEn: '∀x (x ≠ c₀ → ∃y (x ⊗ y = c₁))',
        noteRu: 'Выполняется в конечном поле F₄, но опровергается в кольце Z/8Z.',
        noteEn: 'Holds in finite field F₄, refuted in ring Z/8Z.',
      },
      {
        anchorId: 'reg_zero_div',
        nameRu: 'Нетривиальные делители нуля',
        nameEn: 'Nontrivial Zero Divisors',
        classicLatex: '\\exists a \\neq 0,\\; b \\neq 0\\;\\;(a \\cdot b = 0)',
        blindPatternRu: '∃x,y (x ≠ c₀ ∧ y ≠ c₀ ∧ x ⊗ y = c₀)',
        blindPatternEn: '∃x,y (x ≠ c₀ ∧ y ≠ c₀ ∧ x ⊗ y = c₀)',
        noteRu: 'Отличает составное кольцо Z/8Z от поля F₄.',
        noteEn: 'Separates composite ring Z/8Z from field F₄.',
      },
      {
        anchorId: 'reg_div_unit',
        nameRu: 'Аксиома 2-делимости единицы (Z против Q)',
        nameEn: 'Unit Halving Axiom (Z vs Q)',
        classicLatex: '\\exists y\\;(y + y = 1)',
        blindPatternRu: '∃y (y ⊕ y = c₁)',
        blindPatternEn: '∃y (y ⊕ y = c₁)',
        noteRu: 'Отделяет элементарно неэквивалентные продолжения Z и Q; в char=2 отсекается Lean 4.',
        noteEn: 'Separates Z vs Q; pruned preemptively by Lean 4 in characteristic 2.',
      },
    ],
  },
  {
    id: 'group_theory',
    titleRu: 'Теория групп: вращения тетраэдра A₄',
    titleEn: 'Group Theory: Tetrahedron Rotations A₄',
    branchRu: 'Алгебра · Симметрии',
    branchEn: 'Algebra · Symmetries',
    summaryRu: 'Конечные неабелевы и абелевы группы: ассоциативная композиция с единицей, обратными и некоммутативными вращениями (A₄, |G|=12).',
    summaryEn: 'Finite non-abelian and abelian groups: associative composition with identity, inverses, and non-commuting rotations (A₄, |G|=12).',
    axioms: [
      {
        anchorId: 'reg_group_assoc',
        nameRu: 'Ассоциативность и единица группы',
        nameEn: 'Group Associativity & Identity',
        classicLatex: '(a \\circ b) \\circ c = a \\circ (b \\circ c), \\quad a \\circ e = e \\circ a = a',
        blindPatternRu: '∀x,y,z ((x⊕y)⊕z = x⊕(y⊕z)) и нейтральный c₀ ∈ dcl(∅)',
        blindPatternEn: '∀x,y,z ((x⊕y)⊕z = x⊕(y⊕z)) and neutral c₀ ∈ dcl(∅)',
        noteRu: 'Символ ⊕ обозначает безымянную бинарную операцию сложения/композиции (не обязательно числовую).',
        noteEn: 'Symbol ⊕ denotes an unnamed binary operation / composition (not necessarily numerical addition).',
      },
      {
        anchorId: 'reg_group_inv',
        nameRu: 'Обратные элементы (аксиома группы)',
        nameEn: 'Group Inverses',
        classicLatex: '\\forall g \\in G\\;\\exists g^{-1} \\in G\\;(g \\circ g^{-1} = g^{-1} \\circ g = e)',
        blindPatternRu: '∀x ∃y (x ⊕ y = c₀ ∧ y ⊕ x = c₀)',
        blindPatternEn: '∀x ∃y (x ⊕ y = c₀ ∧ y ⊕ x = c₀)',
        noteRu: 'Любое вращение тетраэдра можно отменить обратным поворотом; на 4 вершинах видны все 12 ориентаций A₄.',
        noteEn: 'Every tetrahedron rotation is inverted by another rotation; 4 labeled vertices reveal all 12 orientations of A₄.',
      },
      {
        anchorId: 'reg_group_noncomm',
        nameRu: 'Некоммутативность (неабелева группа)',
        nameEn: 'Non-Commutativity (Non-Abelian Group)',
        classicLatex: '\\exists a, b \\in G\\;(a \\circ b \\neq b \\circ a), \\quad g^3 = e',
        blindPatternRu: '∃x,y (x ⊕ y ≠ y ⊕ x), отсекает коммутативность в Lean 4',
        blindPatternEn: '∃x,y (x ⊕ y ≠ y ⊕ x), prunes commutativity in Lean 4',
        noteRu: 'Повороты тетраэдра вокруг разных вершин не перестановочны: (1 2 3)∘(1 2 4) ≠ (1 2 4)∘(1 2 3).',
        noteEn: 'Vertex rotations of a tetrahedron do not commute: (1 2 3)∘(1 2 4) ≠ (1 2 4)∘(1 2 3).',
      },
      {
        anchorId: 'reg_loop_nonassoc',
        nameRu: 'Неассоциативная лупа (квазигруппа с единицей)',
        nameEn: 'Non-Associative Loop (Quasigroup with Identity)',
        classicLatex: '\\exists a, b, c\\;((a \\oplus b) \\oplus c \\neq a \\oplus (b \\oplus c))',
        blindPatternRu: 'Сокращение, единица c₀ и обратные подтверждены, но ассоциативность опровергнута',
        blindPatternEn: 'Cancellation, identity c₀, and inverses hold, while associativity is refuted',
        noteRu: 'Редкий контрпример (4 измененные клетки — интеркалатный подквадрат 2×2 в таблице Z₂³) ломает групповую структуру; статистическая интерполяция склонна его сглаживать.',
        noteEn: 'A sparse counterexample (4 changed cells forming a 2×2 intercalate subsquare in Z₂³) breaks associativity; statistical interpolation tends to smooth it away.',
      },
    ],
  },
  {
    id: 'acf_theory',
    titleRu: 'Алгебраически замкнутые поля ACF_p / ACF₀',
    titleEn: 'Algebraically Closed Fields ACF_p / ACF₀',
    branchRu: 'Алгебра · Теория моделей',
    branchEn: 'Algebra · Model Theory',
    summaryRu: 'Эталон «ручной» теории: сильная минимальность, элиминация кванторов и полнота при фиксированной характеристике.',
    summaryEn: 'Benchmark tame theory: strong minimality, quantifier elimination, and completeness in fixed characteristic.',
    axioms: [
      {
        anchorId: 'reg_acf_scheme',
        nameRu: 'Схема алгебраической замкнутости',
        nameEn: 'Algebraic Closure Axiom Schema',
        classicLatex: '\\forall a_0, \\dots, a_{n-1}\\;\\exists x\\;(x^n + a_{n-1}x^{n-1} + \\dots + a_0 = 0)',
        blindPatternRu: 'Бесконечная схема по степеням n ≥ 1 (расширяет аксиомы поля)',
        blindPatternEn: 'Infinite schema over degrees n ≥ 1 (extends field axioms)',
        noteRu: 'Конечным числом опытов схема не проверяется напрямую, но является ключевым теоретико-модельным ориентиром (над ней элиминируются кванторы).',
        noteEn: 'Not directly verifiable by finitely many trials, yet serves as a canonical model-theoretic benchmark with quantifier elimination.',
      },
    ],
  },
  {
    id: 'robinson_q',
    titleRu: 'Арифметика Робинсона Q',
    titleEn: 'Robinson Arithmetic Q',
    branchRu: 'Теория чисел · Логика',
    branchEn: 'Number Theory · Logic',
    summaryRu: 'Конечная первопорядковая аксиоматизация базовой арифметики (все 7 аксиом Q₁–Q₇ без схемы индукции PA). Уже добавление умножения к Q дает геделевскую неполноту и неразрешимость.',
    summaryEn: 'Finite first-order axiomatization of basic arithmetic (all 7 axioms Q₁–Q₇ without the PA induction schema). Adding multiplication already yields Gödel incompleteness and undecidability.',
    axioms: [
      {
        anchorId: 'reg_robinson_q_succ',
        nameRu: 'Аксиомы следования (Q₁–Q₃)',
        nameEn: 'Successor Axioms (Q₁–Q₃)',
        classicLatex: 'S(x) \\neq 0, \\quad S(x) = S(y) \\to x = y, \\quad x = 0 \\lor \\exists y\\,(x = S(y))',
        blindPatternRu: 'Инъективный сдвиг без цикла в нуль; каждый ненулевой элемент — последователь',
        blindPatternEn: 'Injective successor avoiding 0; every nonzero element is a successor',
        noteRu: 'Q₃ заменяет схему индукции конечным требованием наличия предшественника у любого x ≠ 0.',
        noteEn: 'Q₃ replaces induction with the finite requirement that every x ≠ 0 has a predecessor.',
      },
      {
        anchorId: 'reg_robinson_q_arith',
        nameRu: 'Рекурсивные аксиомы сложения и умножения (Q₄–Q₇)',
        nameEn: 'Recursive Addition & Multiplication Axioms (Q₄–Q₇)',
        classicLatex: 'x + 0 = x, \\quad x + S(y) = S(x + y), \\quad x \\cdot 0 = 0, \\quad x \\cdot S(y) = x \\cdot y + x',
        blindPatternRu: 'Конечный рекурсивный базис сложения (+) и умножения (·)',
        blindPatternEn: 'Finite recursive basis for addition (+) and multiplication (·)',
        noteRu: 'Без индукции в Q не доказываются даже ассоциативность и коммутативность сложения, но все истинные Σ₁-предложения стандартной модели ℕ в Q выводимы.',
        noteEn: 'Without induction, Q does not even prove associativity or commutativity of +, yet it proves every true Σ₁ sentence of ℕ.',
      },
    ],
  },
  {
    id: 'automaton_gate',
    titleRu: 'Алгебраическая теория автоматов',
    titleEn: 'Algebraic Automata Theory',
    branchRu: 'Информатика · ФОЛ',
    branchEn: 'CS · First-Order',
    summaryRu: 'Двухступенчатое описание среды: от 3-местного отношения R_T к определимой функции перехода δ.',
    summaryEn: 'Two-stage environment theory: from 3-ary relation R_T to definable transition function δ.',
    axioms: [
      {
        anchorId: 'reg_auto_det',
        nameRu: 'Детерминизм (функциональность переходов)',
        nameEn: 'Determinism (Functional Transitions)',
        classicLatex: 'R_T(s, u, s_1) \\land R_T(s, u, s_2) \\Rightarrow s_1 = s_2 \\quad (\\delta : S \\times U \\to S)',
        blindPatternRu: 'Восстанавливается после редукта шумового бита (лампы)',
        blindPatternEn: 'Restored after reduct removes fluctuating noise bit (lamp)',
        noteRu: 'Позволяет строго определить 2-местную функцию δ(s, u) без конфликта арности.',
        noteEn: 'Justifies defining the 2-ary function δ(s, u) with strict arity hygiene.',
      },
      {
        anchorId: 'reg_auto_inv',
        nameRu: 'Инволютивные переключатели',
        nameEn: 'Involutive Toggle Switches',
        classicLatex: '\\delta(\\delta(s, u), u) = s, \\quad \\exists s\\,\\delta(s, u) \\neq s',
        blindPatternRu: 'Автоматически выделяет бинарные переключатели (дверь, чашка)',
        blindPatternEn: 'Automatically identifies binary toggles (door, cup)',
        noteRu: 'Не требует знания имен объектов или команд.',
        noteEn: 'Requires no object or command names.',
      },
      {
        anchorId: 'reg_auto_noncomm',
        nameRu: 'Некоммутативность (шлюз / препятствие)',
        nameEn: 'Non-Commutativity (Gate / Barrier)',
        classicLatex: '\\exists s, u_1, u_2\\;\\delta(\\delta(s, u_1), u_2) \\neq \\delta(\\delta(s, u_2), u_1)',
        blindPatternRu: 'Опровергает свободную абелеву решетку (отсекается Lean 4)',
        blindPatternEn: 'Refutes global commutativity (pruned by Lean 4)',
        noteRu: 'Проявляет наличие стен и условной проходимости двери.',
        noteEn: 'Reveals walls and conditional doorway traversal.',
      },
    ],
  },
  {
    id: 'projective_harmonic_v4',
    titleRu: 'Проективная геометрия ℂℙ¹: гармоническая четверка и группа Клейна V₄',
    titleEn: 'Projective Geometry ℂℙ¹: Harmonic Quadruple & Klein Four-Group V₄',
    branchRu: 'Геометрия · Режим II',
    branchEn: 'Geometry · Mode II',
    summaryRu: 'Четверное отношение (a,b;c,d) = −1 на комплексной проективной прямой ℂℙ¹ = ℂ ∪ {∞} порождает тернарный оператор H(a,b,c)=d, инвариантный относительно четверной группы Клейна V₄ ◁ S₄.',
    summaryEn: 'Harmonic cross-ratio (a,b;c,d) = −1 on ℂℙ¹ = ℂ ∪ {∞} yields a ternary operator H(a,b,c)=d invariant under the Klein four-group V₄ ◁ S₄.',
    axioms: [
      {
        anchorId: 'reg_harmonic_v4',
        nameRu: 'Гармоническая четверка и инвариантность V₄',
        nameEn: 'Harmonic Quadruple & Klein V₄ Invariance',
        classicLatex: '(a, b; c, d) = \\frac{(a-c)(b-d)}{(a-d)(b-c)} = -1 \\implies d = H(a,b,c) = \\frac{2ab - c(a+b)}{a+b-2c}',
        blindPatternRu: 'H(x,y,z)=H(y,x,z), H(x,y,H(x,y,z))=z, H(z,H(x,y,z),x)=y ⇒ Inv_{V₄}(H) (Lean 4)',
        blindPatternEn: 'H(x,y,z)=H(y,x,z), H(x,y,H(x,y,z))=z, H(z,H(x,y,z),x)=y ⇒ Inv_{V₄}(H) (Lean 4)',
        noteRu: 'Три коротких тождества, найденные в Режиме II без арифметики поля, дедуктивно влекут все 7 нетривиальных симметрий четверки в Lean 4.',
        noteEn: 'Three short Mode-II identities discovered without field arithmetic deductively entail all 7 nontrivial symmetries of the quadruple in Lean 4.',
      },
    ],
  },
  {
    id: 'mixed_ring_definability',
    titleRu: 'Определимость кольца ℤ из одного смешанного предиката R',
    titleEn: 'Definability of Ring ℤ from a Single Mixed Predicate R',
    branchRu: 'Теория моделей · Режим II',
    branchEn: 'Model Theory · Mode II',
    summaryRu: 'Даже при смешении сложения и умножения в одном нефункциональном канале R(x,y,z) ⇔ (x+y=z ∨ x·y=z) полная структура кольца ⟨ℤ; 0, 1, +, −, ·, <⟩ определима без параметров.',
    summaryEn: 'Even when addition and multiplication are merged into a single non-functional channel R(x,y,z) ⇔ (x+y=z ∨ x·y=z), the full ring ⟨ℤ; 0, 1, +, −, ·, <⟩ is parameter-free definable.',
    axioms: [
      {
        anchorId: 'reg_mixed_ring_split',
        nameRu: 'Расщепление R(x,y,z) на сложение (+) и умножение (·)',
        nameEn: 'Splitting R(x,y,z) into Addition (+) and Multiplication (·)',
        classicLatex: 'R(x,y,z) \\iff (x+y=z) \\lor (xy=z) \\;\\Longrightarrow\\; \\varphi_+(x,y,z),\\; \\varphi_{\\cdot}(x,y,z)',
        blindPatternRu: 'Выделение c₀, c₁, сдвига S(y) и двух функциональных предикатов φ₊, φ_· в Режиме II',
        blindPatternEn: 'Parameter-free extraction of c₀, c₁, S(y), and two functional predicates φ₊, φ_· in Mode II',
        noteRu: 'Срабатывает автоматически, когда один канал R содержит коллизии и не упаковывается функциональным банком Режима I.',
        noteEn: 'Triggers automatically whenever a single channel R has collisions and cannot be packed by Mode I functional bank schemas.',
      },
    ],
  },
  {
    id: 'unary_symmetries',
    titleRu: 'Группы преобразований и ретракты',
    titleEn: 'Transformation Groups & Retracts',
    branchRu: 'Геометрия',
    branchEn: 'Geometry',
    summaryRu: 'Симметрии плоских отображений, восстановленные по бинарному ПЗС-датчику 5×5.',
    summaryEn: 'Planar transformation symmetries recovered from a 5×5 binary CCD sensor.',
    axioms: [
      {
        anchorId: 'reg_involution',
        nameRu: 'Инволюция (симметрия порядка 2)',
        nameEn: 'Involution (Order-2 Symmetry)',
        classicLatex: 'f(f(x)) = x',
        blindPatternRu: 'Влечет f⁴(x) = x (теорема Lean 4 lean_involution_imp_order4)',
        blindPatternEn: 'Implies f⁴(x) = x (Lean 4 theorem lean_involution_imp_order4)',
        noteRu: 'Объединяет центральную инверсию и осевое отражение.',
        noteEn: 'Captures central inversion and axial reflection.',
      },
      {
        anchorId: 'reg_cyclic_c4',
        nameRu: 'Циклическая симметрия C₄',
        nameEn: 'Cyclic Symmetry C₄',
        classicLatex: 'f^4(x) = x, \\quad f^2(x) \\neq x',
        blindPatternRu: 'Проверяется эмпирически, если инволюция опровергнута',
        blindPatternEn: 'Tested empirically only when involution is refuted',
        noteRu: 'Поворот на 90° вокруг начала координат.',
        noteEn: '90° rotation around the origin.',
      },
      {
        anchorId: 'reg_idempotent',
        nameRu: 'Идемпотентный ретракт',
        nameEn: 'Idempotent Retract',
        classicLatex: 'f(f(x)) = f(x)',
        blindPatternRu: 'Влечет существование неподвижной точки (Lean 4)',
        blindPatternEn: 'Implies existence of a fixed point (Lean 4)',
        noteRu: 'Стягивание областей к конечному множеству аттракторов.',
        noteEn: 'Collapses regions onto fixed attractor points.',
      },
    ],
  },
];

function isConfirmed(axioms: TheoryAxiomState[], id: string): boolean {
  return axioms.some(
    (a) => a.schema.id === id && (a.status === 'confirmed_practice' || a.status === 'derived_lean')
  );
}

function isRefuted(axioms: TheoryAxiomState[], id: string): boolean {
  return axioms.some((a) => a.schema.id === id && a.status === 'refuted');
}

function getAxiom(axioms: TheoryAxiomState[], id: string): TheoryAxiomState | undefined {
  return axioms.find((a) => a.schema.id === id);
}

function collectRegistryLaws(axioms: TheoryAxiomState[], ids: string[]): {
  ru: string[];
  en: string[];
} {
  const ru: string[] = [];
  const en: string[] = [];
  for (const id of ids) {
    const ax = getAxiom(axioms, id);
    if (!ax || (ax.status !== 'confirmed_practice' && ax.status !== 'derived_lean')) continue;
    if (ax.schema.registryLawRu) ru.push(ax.schema.registryLawRu);
    if (ax.schema.registryLawEn) en.push(ax.schema.registryLawEn);
  }
  return { ru, en };
}

/**
 * Post-hoc encyclopedia matcher ("Реестр известных теорий").
 * Runs strictly OUTSIDE the blind discovery agent: translates confirmed
 * unnamed first-order axioms into human-readable names of classical theories.
 */
export function matchKnownTheory(
  axioms: TheoryAxiomState[],
  signature: string[]
): RecognizedTheoryMatch | null {
  const conic = getAxiom(axioms, 'synth_rcf_conic');
  const conicConfirmed = isConfirmed(axioms, 'synth_rcf_conic');
  const eqAreasConfirmed = isConfirmed(axioms, 'synth_rcf_equal_areas');
  const conicIsEllipse = Boolean(conic?.schema.descRu.includes('эллиптический'));
  const conicIsHyperbola = Boolean(conic?.schema.descRu.includes('Гиперболическая'));

  if (conicConfirmed && conicIsEllipse && eqAreasConfirmed) {
    const matched = collectRegistryLaws(axioms, ['synth_rcf_conic', 'synth_rcf_equal_areas']);
    return {
      id: 'celestial_kepler',
      theoryAnchorId: 'celestial_kepler',
      titleRu: 'Небесная механика: 1-й и 2-й законы Кеплера',
      titleEn: 'Celestial Mechanics: Kepler 1st & 2nd Laws',
      shortRu: 'Небесная механика (Кеплер)',
      shortEn: 'Celestial Mechanics (Kepler)',
      matchedLawsRu: matched.ru,
      matchedLawsEn: matched.en,
      matchedCount: Math.max(2, matched.ru.length),
    };
  }

  if (conicConfirmed && conicIsHyperbola && eqAreasConfirmed) {
    const matched = collectRegistryLaws(axioms, [
      'synth_rcf_conic',
      'synth_rcf_equal_areas',
      'synth_lin_affine_step',
    ]);
    return {
      id: 'hyperbolic_dynamics',
      theoryAnchorId: 'hyperbolic_dynamics',
      titleRu: 'Гиперболическая динамика с сохранением площади сектора (СТО / рассеяние)',
      titleEn: 'Hyperbolic Sector-Area Dynamics (SR / Scattering)',
      shortRu: 'Гиперболическая динамика',
      shortEn: 'Hyperbolic Dynamics',
      matchedLawsRu: matched.ru.length > 0 ? matched.ru : ['Гиперболический инвариант', 'Сохранение площади сектора'],
      matchedLawsEn: matched.en.length > 0 ? matched.en : ['Hyperbolic invariant', 'Sector-area conservation'],
      matchedCount: Math.max(2, matched.ru.length),
    };
  }

  if (isConfirmed(axioms, 'synth_rcf_quartic') && eqAreasConfirmed) {
    return {
      id: 'vortex_hydrodynamics',
      theoryAnchorId: 'vortex_hydrodynamics',
      titleRu: 'Вихревая гидродинамика (линия тока степени 4 + закон площадей)',
      titleEn: 'Vortex Hydrodynamics (Quartic Streamline + Area Law)',
      shortRu: 'Вихревая гидродинамика',
      shortEn: 'Vortex Hydrodynamics',
      matchedLawsRu: ['Линия тока степени 4 (биквадрат)', 'Сохранение секторной скорости'],
      matchedLawsEn: ['Degree-4 quartic streamline', 'Areal velocity conservation'],
      matchedCount: 2,
    };
  }

  if (isConfirmed(axioms, 'synth_rcf_rational')) {
    return {
      id: 'rational_eos',
      theoryAnchorId: 'rational_eos',
      titleRu: 'Уравнение состояния среды (дробно-рациональная теория RCF)',
      titleEn: 'Equation of State (Rational RCF Theory)',
      shortRu: 'Уравнение состояния (RCF)',
      shortEn: 'Equation of State (RCF)',
      matchedLawsRu: ['Дробно-рациональный инвариант y·Q₃(x) + P₃(x) = 0'],
      matchedLawsEn: ['Rational invariant y·Q₃(x) + P₃(x) = 0'],
      matchedCount: 1,
    };
  }

  if (isConfirmed(axioms, 'synth_jet_speed') || isConfirmed(axioms, 'synth_jet_noether')) {
    const ru: string[] = [];
    const en: string[] = [];
    if (isConfirmed(axioms, 'synth_jet_speed')) {
      ru.push('Сохранение кинетической энергии (‖Δp‖² = const)');
      en.push('Kinetic energy conservation (‖Δp‖² = const)');
    }
    if (isConfirmed(axioms, 'synth_jet_noether')) {
      ru.push('Сохранение канонического импульса в 1-джете');
      en.push('Canonical momentum integral in 1-jet');
    }
    return {
      id: 'jet_dynamics',
      theoryAnchorId: 'jet_dynamics',
      titleRu: 'Динамика 1-джета (интегралы движения Лагранжа / Лоренца)',
      titleEn: '1-Jet Dynamics (Lagrangian / Lorentz Integrals)',
      shortRu: 'Динамика 1-джета',
      shortEn: '1-Jet Dynamics',
      matchedLawsRu: ru,
      matchedLawsEn: en,
      matchedCount: ru.length,
    };
  }

  if (
    isConfirmed(axioms, 'synth_rcf_poly_fn') ||
    isConfirmed(axioms, 'synth_rcf_quartic') ||
    isConfirmed(axioms, 'synth_omin_trig') ||
    isConfirmed(axioms, 'synth_lin_manifold') ||
    isConfirmed(axioms, 'synth_lin_affine_step') ||
    conicConfirmed
  ) {
    const matchedIds = [
      'synth_lin_manifold',
      'synth_lin_affine_step',
      'synth_rcf_conic',
      'synth_rcf_poly_fn',
      'synth_rcf_quartic',
      'synth_omin_trig',
    ].filter((id) => isConfirmed(axioms, id));
    return {
      id: 'analytic_rcf',
      theoryAnchorId: 'analytic_rcf',
      titleRu: 'Аналитическая кинематика (RCF / o-минимальное расширение)',
      titleEn: 'Analytic Kinematics (RCF / o-minimal Expansion)',
      shortRu: 'Кинематика (RCF)',
      shortEn: 'Kinematics (RCF)',
      matchedLawsRu: matchedIds.map((id) => getAxiom(axioms, id)!.schema.registryLawRu ?? getAxiom(axioms, id)!.schema.formula),
      matchedLawsEn: matchedIds.map((id) => getAxiom(axioms, id)!.schema.registryLawEn ?? getAxiom(axioms, id)!.schema.formula),
      matchedCount: matchedIds.length,
    };
  }

  if (
    isConfirmed(axioms, 'b_assoc') &&
    isConfirmed(axioms, 'b_comm') &&
    isConfirmed(axioms, 'b_neutral') &&
    isConfirmed(axioms, 't_dist') &&
    isConfirmed(axioms, 't_unit_inv')
  ) {
    const matched = collectRegistryLaws(axioms, ['b_assoc', 'b_comm', 'b_neutral', 't_dist', 't_unit_inv']);
    return {
      id: 'field_theory',
      theoryAnchorId: 'field_theory',
      titleRu: 'Теория полей (коммутативное кольцо с обратимыми ненулевыми элементами)',
      titleEn: 'Field Theory (Commutative Ring with Inverses)',
      shortRu: 'Теория полей',
      shortEn: 'Field Theory',
      matchedLawsRu: matched.ru,
      matchedLawsEn: matched.en,
      matchedCount: matched.ru.length,
    };
  }

  if (isConfirmed(axioms, 't_zero_div')) {
    const matched = collectRegistryLaws(axioms, ['b_assoc', 'b_comm', 'b_neutral', 't_dist', 't_zero_div']);
    return {
      id: 'ring_zero_divisors',
      theoryAnchorId: 'field_theory',
      titleRu: 'Кольцо с делителями нуля',
      titleEn: 'Ring with Zero Divisors',
      shortRu: 'Кольцо с делителями нуля',
      shortEn: 'Ring w/ Zero Divisors',
      matchedLawsRu: matched.ru.length > 0 ? matched.ru : ['Делители нуля'],
      matchedLawsEn: matched.en.length > 0 ? matched.en : ['Zero divisors'],
      matchedCount: Math.max(1, matched.ru.length),
    };
  }

  if (
    isConfirmed(axioms, 'mode2_h_sym12') &&
    isConfirmed(axioms, 'mode2_h_inv3') &&
    isConfirmed(axioms, 'mode2_h_swap')
  ) {
    const matched = collectRegistryLaws(axioms, [
      'mode2_h_sym12',
      'mode2_h_inv3',
      'mode2_h_swap',
      'h_klein_v4',
    ]);
    return {
      id: 'projective_harmonic_v4',
      theoryAnchorId: 'projective_harmonic_v4',
      titleRu: 'Проективная геометрия ℂℙ¹: гармоническая четверка и группа Клейна V₄',
      titleEn: 'Projective Geometry ℂℙ¹: Harmonic Quadruple & Klein Four-Group V₄',
      shortRu: 'Гармоника ℂℙ¹ (V₄)',
      shortEn: 'Harmonic ℂℙ¹ (V₄)',
      matchedLawsRu: matched.ru.length > 0 ? matched.ru : ['Гармоническая четверка', 'Группа Клейна V₄'],
      matchedLawsEn: matched.en.length > 0 ? matched.en : ['Harmonic quadruple', 'Klein group V₄'],
      matchedCount: Math.max(3, matched.ru.length),
    };
  }

  if (
    isConfirmed(axioms, 'mode2_def_c0_c1') &&
    isConfirmed(axioms, 'mode2_split_add') &&
    isConfirmed(axioms, 'mode2_split_mul')
  ) {
    const matched = collectRegistryLaws(axioms, [
      'mode2_def_c0_c1',
      'mode2_split_add',
      'mode2_split_mul',
      't_dist',
    ]);
    return {
      id: 'mixed_ring_definability',
      theoryAnchorId: 'mixed_ring_definability',
      titleRu: 'Кольцо ℤ, расщепленное из одного смешанного предиката R(x,y,z)',
      titleEn: 'Ring ℤ Recovered from Single Mixed Predicate R(x,y,z)',
      shortRu: 'Кольцо ℤ из R (Режим II)',
      shortEn: 'Ring ℤ from R (Mode II)',
      matchedLawsRu: matched.ru,
      matchedLawsEn: matched.en,
      matchedCount: matched.ru.length,
    };
  }

  if (isConfirmed(axioms, 't_dist') && isConfirmed(axioms, 't_div_c1')) {
    const matched = collectRegistryLaws(axioms, ['b_assoc', 'b_comm', 't_dist']);
    return {
      id: 'divisible_ring',
      theoryAnchorId: 'field_theory',
      titleRu: 'Делимое кольцо (тип поля рациональных чисел Q)',
      titleEn: 'Divisible Ring (Q-type)',
      shortRu: 'Делимое кольцо (Q)',
      shortEn: 'Divisible Ring (Q)',
      matchedLawsRu: [...matched.ru, 'Делимость единицы пополам (∃y y⊕y=c₁)'],
      matchedLawsEn: [...matched.en, 'Unit halving (∃y y⊕y=c₁)'],
      matchedCount: matched.ru.length + 1,
    };
  }

  if (isConfirmed(axioms, 't_dist') && isRefuted(axioms, 't_div_c1')) {
    const matched = collectRegistryLaws(axioms, ['b_assoc', 'b_comm', 't_dist']);
    return {
      id: 'discrete_ring',
      theoryAnchorId: 'field_theory',
      titleRu: 'Дискретное неделимое кольцо (тип Z)',
      titleEn: 'Discrete Indivisible Ring (Z-type)',
      shortRu: 'Дискретное кольцо (Z)',
      shortEn: 'Discrete Ring (Z)',
      matchedLawsRu: [...matched.ru, 'Неделимость единицы (¬∃y y⊕y=c₁)'],
      matchedLawsEn: [...matched.en, 'Indivisible unit (¬∃y y⊕y=c₁)'],
      matchedCount: matched.ru.length + 1,
    };
  }

  if (
    isConfirmed(axioms, 'b_neutral') &&
    isConfirmed(axioms, 'b_cancel') &&
    isConfirmed(axioms, 'b_inverse') &&
    isRefuted(axioms, 'b_assoc')
  ) {
    const matched = collectRegistryLaws(axioms, ['b_neutral', 'b_cancel', 'b_inverse', 'b_noncomm']);
    return {
      id: 'nonassoc_loop',
      theoryAnchorId: 'group_theory',
      titleRu: 'Неассоциативная лупа (квазигруппа с единицей)',
      titleEn: 'Non-Associative Loop (Quasigroup with Identity)',
      shortRu: 'Неассоциативная лупа',
      shortEn: 'Non-Assoc Loop',
      matchedLawsRu: [...matched.ru, 'Контрпример к ассоциативности'],
      matchedLawsEn: [...matched.en, 'Associativity counterexample'],
      matchedCount: matched.ru.length + 1,
    };
  }

  if (
    isConfirmed(axioms, 'b_assoc') &&
    isConfirmed(axioms, 'b_neutral') &&
    isConfirmed(axioms, 'b_inverse') &&
    (isConfirmed(axioms, 'b_noncomm') || isRefuted(axioms, 'b_comm'))
  ) {
    const matched = collectRegistryLaws(axioms, ['b_assoc', 'b_neutral', 'b_inverse', 'b_noncomm']);
    return {
      id: 'nonabelian_group',
      theoryAnchorId: 'group_theory',
      titleRu: 'Теория групп: неабелева группа',
      titleEn: 'Group Theory: Non-Abelian Group',
      shortRu: 'Неабелева группа',
      shortEn: 'Non-Abelian Group',
      matchedLawsRu: matched.ru.length > 0 ? matched.ru : ['Ассоциативность', 'Единица', 'Обратные', 'Некоммутативность'],
      matchedLawsEn: matched.en.length > 0 ? matched.en : ['Associativity', 'Identity', 'Inverses', 'Non-commutativity'],
      matchedCount: Math.max(3, matched.ru.length),
    };
  }

  if (
    isConfirmed(axioms, 'b_assoc') &&
    isConfirmed(axioms, 'b_neutral') &&
    isConfirmed(axioms, 'b_inverse') &&
    isConfirmed(axioms, 'b_comm') &&
    !isConfirmed(axioms, 't_dist')
  ) {
    const matched = collectRegistryLaws(axioms, ['b_assoc', 'b_neutral', 'b_inverse', 'b_comm']);
    return {
      id: 'abelian_group',
      theoryAnchorId: 'group_theory',
      titleRu: 'Теория групп: абелева группа',
      titleEn: 'Group Theory: Abelian Group',
      shortRu: 'Абелева группа',
      shortEn: 'Abelian Group',
      matchedLawsRu: matched.ru,
      matchedLawsEn: matched.en,
      matchedCount: matched.ru.length,
    };
  }

  if (
    isConfirmed(axioms, 'ub_torsion_free') &&
    (isConfirmed(axioms, 'synth_piecewise_mod2') || isConfirmed(axioms, 'synth_global_affine'))
  ) {
    const matched = collectRegistryLaws(axioms, ['b_assoc', 'b_comm', 'b_cancel']);
    return {
      id: 'positive_semigroup_dyn',
      theoryAnchorId: 'field_theory',
      titleRu: 'Положительная аддитивная полугруппа с синтезированным оператором',
      titleEn: 'Positive Additive Semigroup with Synthesized Operator',
      shortRu: 'Полугруппа + оператор f',
      shortEn: 'Semigroup + operator f',
      matchedLawsRu: [...matched.ru, 'Неразложимый атом c₁', 'Синтезированный оператор f'],
      matchedLawsEn: [...matched.en, 'Indecomposable atom c₁', 'Synthesized operator f'],
      matchedCount: matched.ru.length + 2,
    };
  }

  if (
    isConfirmed(axioms, 'act_deterministic') &&
    isConfirmed(axioms, 'act_reversible') &&
    isConfirmed(axioms, 'act_involutive_toggle')
  ) {
    const matched = collectRegistryLaws(axioms, [
      'act_deterministic',
      'act_involutive_toggle',
      'act_noncomm_gate',
    ]);
    return {
      id: 'automaton_gate',
      theoryAnchorId: 'automaton_gate',
      titleRu: 'Детерминированный автомат с переключателями и шлюзом',
      titleEn: 'Deterministic Automaton with Toggles & Gate',
      shortRu: 'Автомат со шлюзом',
      shortEn: 'Automaton w/ Gate',
      matchedLawsRu: matched.ru,
      matchedLawsEn: matched.en,
      matchedCount: matched.ru.length,
    };
  }

  if (isConfirmed(axioms, 'act_deterministic')) {
    return {
      id: 'det_transition_system',
      theoryAnchorId: 'automaton_gate',
      titleRu: 'Детерминированная система переходов',
      titleEn: 'Deterministic Transition System',
      shortRu: 'Система переходов',
      shortEn: 'Transition System',
      matchedLawsRu: ['Детерминизм переходов автомата'],
      matchedLawsEn: ['Deterministic automaton transitions'],
      matchedCount: 1,
    };
  }

  if (isConfirmed(axioms, 'b_comm') && (signature.includes('⊕') || signature.includes('⊗'))) {
    const matched = collectRegistryLaws(axioms, ['b_comm', 'b_assoc', 'b_cancel']);
    return {
      id: 'commutative_algebra',
      theoryAnchorId: 'field_theory',
      titleRu: 'Коммутативная алгебраическая структура',
      titleEn: 'Commutative Algebraic Structure',
      shortRu: 'Коммутативная алгебра',
      shortEn: 'Commutative Algebra',
      matchedLawsRu: matched.ru,
      matchedLawsEn: matched.en,
      matchedCount: matched.ru.length,
    };
  }

  if (isConfirmed(axioms, 'u_involution')) {
    return {
      id: 'involutive_symmetry',
      theoryAnchorId: 'unary_symmetries',
      titleRu: 'Инволютивная симметрия (группа порядка 2)',
      titleEn: 'Involutive Symmetry (Order-2 Group)',
      shortRu: 'Инволюция',
      shortEn: 'Involution',
      matchedLawsRu: ['Инволюция (симметрия порядка 2)'],
      matchedLawsEn: ['Involution (order-2 symmetry)'],
      matchedCount: 1,
    };
  }
  if (isConfirmed(axioms, 'u_order4')) {
    return {
      id: 'cyclic_c4',
      theoryAnchorId: 'unary_symmetries',
      titleRu: 'Циклическая симметрия порядка 4 (группа C₄)',
      titleEn: 'Cyclic Order-4 Symmetry (Group C₄)',
      shortRu: 'Циклическая группа C₄',
      shortEn: 'Cyclic Group C₄',
      matchedLawsRu: ['Циклическая симметрия C₄'],
      matchedLawsEn: ['Cyclic symmetry C₄'],
      matchedCount: 1,
    };
  }
  if (isConfirmed(axioms, 'u_idempotent')) {
    return {
      id: 'idempotent_retract',
      theoryAnchorId: 'unary_symmetries',
      titleRu: 'Идемпотентная динамика (стягивание к неподвижным точкам)',
      titleEn: 'Idempotent Dynamics (Retraction to Fixed Points)',
      shortRu: 'Идемпотентный ретракт',
      shortEn: 'Idempotent Retract',
      matchedLawsRu: ['Идемпотентный ретракт'],
      matchedLawsEn: ['Idempotent retract'],
      matchedCount: 1,
    };
  }

  return null;
}
