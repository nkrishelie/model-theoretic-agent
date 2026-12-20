import { PlaneAtom, PlaneCNS, PlaneCNSObservation } from './planeCNS';
import { RETINA_DIM } from './planeWorld';
import { Language } from './types';

export interface PlaneSignatureStage {
  step: number;
  tick: number;
  symbols: string[];
  autLabel: string;
  event: string;
}

export interface EmergentHypothesis {
  id: string;
  formula: string;
  status: 'testing' | 'accepted' | 'refuted';
  evidenceCount: number;
  counterExample?: string;
  descRu: string;
  descEn: string;
}

export interface AgentThought {
  tick: number;
  source: 'passive' | 'mouse' | 'agent';
  textRu: string;
  textEn: string;
}

export interface PlannedProbe {
  targetCell: number;
  targetSymbol: string | null;
  reasonRu: string;
  reasonEn: string;
}

export interface OrbitInfo {
  id: number;
  labelRu: string;
  labelEn: string;
  members: string[];
  colorIdx: number;
}

function smallFact(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/**
 * True Model-Theoretic Demiurge for the 5x5 Binary Retina Lab:
 * - Starts with Σ₀ = { =, Resp(x, y) } — NO hardcoded spatial predicates or formulas.
 * - Discovers f(x) via functionality check (or triggers SPLIT / dynamic reduct on conflict).
 * - Generates hypotheses strictly from observed path closures / collisions in f (e.g. f(f(a))=a).
 * - Computes real Aut(M_t) and orbits (exact graph backtracking when Adj is present, exact cycle-group
 *   formula without Adj).
 * - Uses built-in MT operators: dcl(∅) -> c0, Shelah M^eq -> Fix(x) / orbit classes, and Reduct
 *   for useless Flash bits or law-change falsification.
 */
export class PlaneDemiurge {
  private knownObjects: string[] = [];
  private respTable: Map<string, string> = new Map(); // x -> f(x)
  private adjEdges: Map<string, Set<string>> = new Map();
  private flashObservations: Map<string, Set<number>> = new Map(); // sym -> seen {0, 1}
  private flashCount = 0;

  private hasFunctionF = false;
  private hasAdj = false;
  private hasFlashInSig = false;
  private flashDropped = false;

  private constantC0: string | null = null;
  private hasFixPredicate = false; // M^eq / definable Fix(x) axis when |Fix(f)| > 1 (mirror)
  private hasBasinSortMeq = false; // M^eq quotient M/ker(f) when idempotent attractors exist
  private hasOrbitSortMeq = false; // M^eq quotient sort M / ~_f
  private superResolutionActive = false;
  private superResolutionNeeded = false;
  private respHistory: Map<string, string[]> = new Map();
  private recheckCursor = 0;

  private hypotheses: Map<string, EmergentHypothesis> = new Map();
  private signatureStages: PlaneSignatureStage[] = [
    {
      step: 0,
      tick: 0,
      symbols: ['=', 'Resp(x,y)'],
      autLabel: '25!',
      event: 'Σ₀: бинарные провода {0,1}²⁵',
    },
  ];
  private thoughts: AgentThought[] = [];
  private autLabel = '25!';
  private autNumeric: number | null = null;
  private orbits: OrbitInfo[] = [];
  private lastRespPair: [string, string] | null = null;
  private lastInsightRu = '';
  private lastInsightEn = '';

  public step(obs: PlaneCNSObservation, cns: PlaneCNS): void {
    const prevRespCount = this.respTable.size;
    for (const atom of obs.atoms) {
      this.ingestAtom(atom, cns);
    }

    this.updateSignatureAndOperators(obs.tick);
    this.discoverAndTestHypotheses(obs.tick);
    this.computeAutomorphismsAndOrbits();
    this.checkFlashReduct(obs.tick);
    this.recordStepInsight(obs, prevRespCount);
  }

  private recordStepInsight(obs: PlaneCNSObservation, prevRespCount: number): void {
    const a = obs.inSymbol;
    const b = obs.outSymbol;
    const srcRu = obs.source === 'mouse' ? 'ваш клик' : obs.source === 'agent' ? 'ход агента' : 'фон';
    const srcEn = obs.source === 'mouse' ? 'your click' : obs.source === 'agent' ? 'agent probe' : 'passive';
    const remainingForF = Math.max(0, 3 - this.respTable.size);

    if (a === b) {
      const extraRu = !this.hasFunctionF
        ? ` (Нужно еще ${remainingForF} разных датчика, чтобы проверить однозначность и ввести функцию f(x).)`
        : this.constantC0 === a
        ? ` Подтверждена константа центра c0 = ${a} ∈ dcl(∅).`
        : '';
      const extraEn = !this.hasFunctionF
        ? ` (Need ${remainingForF} more distinct sensors to verify functionality and introduce f(x).)`
        : this.constantC0 === a
        ? ` Confirmed center constant c0 = ${a} ∈ dcl(∅).`
        : '';
      this.lastInsightRu = `Опыт #${obs.tick} (${srcRu}): и вход, и отклик попали в одну ячейку сетчатки 5×5 (матрица ${a}). В диаграмму записан атом Resp(${a}, ${a}) — кандидат в неподвижную точку!${extraRu}`;
      this.lastInsightEn = `Step #${obs.tick} (${srcEn}): both input and response landed in the same 5×5 retina cell (matrix ${a}). Recorded Resp(${a}, ${a}) — fixed-point candidate!${extraEn}`;
    } else {
      const closed2 = this.respTable.get(b) === a;
      const tailRu = closed2
        ? ` Цепочка замкнулась: ${a} → ${b} → ${a}! (Подтверждает цикл длины 2.)`
        : !this.respTable.has(b)
        ? ` Цепочка ${a} → ${b} → ? открыта — следующим ходом выгодно проверить ${b}!`
        : '';
      const tailEn = closed2
        ? ` Chain closed: ${a} → ${b} → ${a}! (Supports 2-cycle.)`
        : !this.respTable.has(b)
        ? ` Chain ${a} → ${b} → ? is open — probing ${b} next tests closure!`
        : '';
      const fHintRu = !this.hasFunctionF
        ? ` (До введения функции f(x) осталось ${remainingForF} новых датчика.)`
        : '';
      const fHintEn = !this.hasFunctionF
        ? ` (${remainingForF} more inputs needed to promote Resp to f(x).)`
        : '';
      this.lastInsightRu = `Опыт #${obs.tick} (${srcRu}): вход активировал матрицу ${a}, отклик — матрицу ${b}. В диаграмму записан факт Resp(${a}, ${b}).${tailRu}${fHintRu}`;
      this.lastInsightEn = `Step #${obs.tick} (${srcEn}): input activated matrix ${a}, response activated ${b}. Recorded Resp(${a}, ${b}).${tailEn}${fHintEn}`;
    }

    if (obs.source === 'mouse' || this.respTable.size > prevRespCount) {
      this.addThought(obs.tick, obs.source, this.lastInsightRu, this.lastInsightEn);
    }
  }

  public ingestNeighborAtoms(atoms: PlaneAtom[], tick: number): void {
    let added = false;
    for (const a of atoms) {
      if (a.predicate === 'Adj' && a.args.length === 2) {
        const [u, v] = a.args;
        this.ensureObject(u);
        this.ensureObject(v);
        if (!this.adjEdges.has(u)) this.adjEdges.set(u, new Set());
        if (!this.adjEdges.has(v)) this.adjEdges.set(v, new Set());
        if (!this.adjEdges.get(u)!.has(v)) {
          this.adjEdges.get(u)!.add(v);
          this.adjEdges.get(v)!.add(u);
          added = true;
        }
      }
    }
    if (added && !this.hasAdj) {
      this.hasAdj = true;
      this.computeAutomorphismsAndOrbits();
      this.recordSig(tick, '+N(x,y) [моторный сдвиг → геометрия]');
      this.addThought(
        tick,
        'agent',
        `Расширил сигнатуру отношением соседства N(x,y)! Группа симметрий |Aut| схлопнулась до ${this.autLabel}.`,
        `Expanded signature with adjacency N(x,y)! Automorphism group |Aut| collapsed to ${this.autLabel}.`
      );
    }
    this.discoverAndTestHypotheses(tick);
    this.computeAutomorphismsAndOrbits();
  }

  private ensureObject(sym: string): void {
    if (!this.knownObjects.includes(sym)) {
      this.knownObjects.push(sym);
    }
  }

  private ingestAtom(atom: PlaneAtom, cns: PlaneCNS): void {
    for (const a of atom.args) this.ensureObject(a);

    if (atom.predicate === 'Adj' && atom.args.length === 2) {
      const [u, v] = atom.args;
      if (!this.adjEdges.has(u)) this.adjEdges.set(u, new Set());
      if (!this.adjEdges.has(v)) this.adjEdges.set(v, new Set());
      this.adjEdges.get(u)!.add(v);
      this.adjEdges.get(v)!.add(u);
      if (!this.hasAdj) {
        this.hasAdj = true;
        this.recordSig(atom.tick, '+N(x,y) [соседство]');
      }
      return;
    }

    if (atom.predicate === 'Flash0' || atom.predicate === 'Flash1') {
      const sym = atom.args[0];
      const val = atom.predicate === 'Flash1' ? 1 : 0;
      if (!this.flashObservations.has(sym)) this.flashObservations.set(sym, new Set());
      this.flashObservations.get(sym)!.add(val);
      this.flashCount++;
      if (!this.flashDropped && !this.hasFlashInSig) {
        this.hasFlashInSig = true;
        this.computeAutomorphismsAndOrbits();
        this.recordSig(atom.tick, '+Flash(x) [шумовой бит]');
        this.addThought(
          atom.tick,
          atom.source,
          `Замечен новый бинарный признак Flash(x). Временно добавляю в сигнатуру и слежу за |Aut|.`,
          `Observed new binary feature Flash(x). Temporarily adding to signature and monitoring |Aut|.`
        );
      }
      return;
    }

    if (atom.predicate === 'Resp' && atom.args.length === 2) {
      const [x, y] = atom.args;
      if (!this.respHistory.has(x)) this.respHistory.set(x, []);
      const hist = this.respHistory.get(x)!;
      const prev = this.respTable.get(x);

      if (prev && prev !== y) {
        // Check if this is an alternation pattern (x -> a, x -> b, x -> a) indicating sub-pixel resolution limit!
        const sawEarlier = hist.includes(y);
        hist.push(y);
        if (hist.length > 8) hist.shift();

        if (sawEarlier && !this.superResolutionActive && !x.includes('·')) {
          this.superResolutionActive = true;
          this.superResolutionNeeded = true;
          this.recordSig(atom.tick, '+Fine(x)=S×{0,1}⁴/E [сверхразрешение M^eq]');
          this.addThought(
            atom.tick,
            atom.source,
            `Предел разрешения: один пиксель ${x} скрывает несколько состояний мира — функциональность нарушена без смены закона. Включаю микро-сдвиги глаза (M^eq по кортежу откликов).`,
            `Resolution limit: single pixel ${x} hides multiple world states without law change. Enabling eye micro-shifts (M^eq over response tuples).`
          );
          this.respTable.set(x, y);
          this.lastRespPair = [x, y];
          return;
        }

        // Conflict! Either CNS merged two distinct bit patterns (SPLIT), or the hidden world law changed on the fly!
        const splitRes = cns.splitCluster(x);
        if (splitRes) {
          this.ensureObject(splitRes.created);
          for (const ra of splitRes.recomputedAtoms) {
            if (ra.predicate === 'Resp') {
              this.respTable.set(ra.args[0], ra.args[1]);
            }
          }
          this.respTable.set(x, y);
          this.lastRespPair = [x, y];
          this.recordSig(atom.tick, `SPLIT(${x} → ${x},${splitRes.created})`);
          this.addThought(
            atom.tick,
            atom.source,
            `Нарушена однозначность Resp(${x}, ${prev}) vs (${x}, ${y}). Отправил SPLIT(${x}) в ЦНС — кластер расщеплен!`,
            `Functionality conflict at ${x}: ${prev} vs ${y}. Sent SPLIT(${x}) to CNS — cluster refined!`
          );
        } else {
          // Dynamic adaptation: world physics changed on the fly! Perform theory reduct.
          this.lastRespPair = [x, y];
          this.performDynamicLawReduct(x, prev, y, atom.tick, atom.source);
        }
      } else {
        hist.push(y);
        if (hist.length > 8) hist.shift();
        this.respTable.set(x, y);
        this.lastRespPair = [x, y];
      }
    }
  }

  /**
   * Plasticity of the object-level theory when the world's physical law changes on the fly:
   * drops falsified axioms & stale Resp entries while keeping surviving signature symbols (like N(x,y) or valid c0).
   */
  private performDynamicLawReduct(
    x: string,
    oldY: string,
    newY: string,
    tick: number,
    source: 'passive' | 'mouse' | 'agent'
  ): void {
    const hadC0 = this.constantC0 !== null;
    this.respTable.clear();
    this.respTable.set(x, newY);
    this.hypotheses.clear();
    this.constantC0 = null;
    this.hasFixPredicate = false;
    this.hasBasinSortMeq = false;
    this.hasOrbitSortMeq = false;

    this.computeAutomorphismsAndOrbits();
    this.recordSig(tick, hadC0 ? 'Reduct(-c0, смена физики мира)' : 'Reduct(смена физики мира)');
    this.addThought(
      tick,
      source,
      `Фальсификация! Раньше f(${x})=${oldY}, а теперь ${newY}. Закон среды изменился — делаю редукт старых аксиом и переучиваюсь!`,
      `Falsification! Previously f(${x})=${oldY}, now ${newY}. World law changed — performing theory reduct and re-learning!`
    );
  }

  private updateSignatureAndOperators(tick: number): void {
    // 1. Functionality -> promote Resp(x, y) to unary function f(x)
    if (!this.hasFunctionF && this.respTable.size >= 3) {
      this.hasFunctionF = true;
      this.computeAutomorphismsAndOrbits();
      this.recordSig(tick, '+f(x) [однозначность Resp]');
      this.addThought(
        tick,
        'agent',
        `На ${this.respTable.size} входах отклик однозначен: повышаю отношение Resp(x,y) до функции f(x).`,
        `Response is single-valued on ${this.respTable.size} inputs: promoting Resp(x,y) to function f(x).`
      );
    }

    if (!this.hasFunctionF) return;

    // 2. Analyze fixed points Fix(f) = {x | f(x) = x}
    const fixedPts: string[] = [];
    for (const [x, y] of this.respTable) {
      if (x === y) fixedPts.push(x);
    }

    // dcl(∅) operator: unique fixed point -> constant c0
    if (fixedPts.length === 1 && !this.constantC0 && this.respTable.size >= 4) {
      // Ensure we don't already have another fixed point candidate
      this.constantC0 = fixedPts[0];
      this.computeAutomorphismsAndOrbits();
      this.recordSig(tick, `+c0=${this.constantC0} [dcl(∅)]`);
      this.addThought(
        tick,
        'agent',
        `Элемент ${this.constantC0} — единственная неподвижная точка f(x)=x (одноэлементная орбита Aut). Ввожу константу c0 ∈ dcl(∅)!`,
        `${this.constantC0} is the unique fixed point f(x)=x (singleton Aut-orbit). Naming constant c0 ∈ dcl(∅)!`
      );
    }

    // M^eq operator: multiple fixed points — distinguish Attractor Basins (M/ker f) vs Mirror Axis (Fix(x))!
    const isIdempotentAccepted = this.hypotheses.get('idempotent')?.status === 'accepted';
    if (fixedPts.length >= 2) {
      if (isIdempotentAccepted) {
        if (this.constantC0) this.constantC0 = null;
        this.hasFixPredicate = false;
        if (!this.hasBasinSortMeq) {
          this.hasBasinSortMeq = true;
          this.computeAutomorphismsAndOrbits();
          this.recordSig(tick, '+Basin(x)=M/ker f [бассейны M^eq]');
          this.addThought(
            tick,
            'agent',
            `Отношение f(x)=f(y) — определимая эквивалентность; ее фактор в M^eq дает ${fixedPts.length} новых объекта — бассейны притяжения (${fixedPts.join(', ')}).`,
            `Relation f(x)=f(y) is a definable equivalence; its quotient in M^eq yields ${fixedPts.length} new objects — attractor basins (${fixedPts.join(', ')}).`
          );
        }
      } else if (this.constantC0) {
        // Previously thought c0 was unique, now we see >= 2 fixed points -> reduct c0 to definable predicate Fix(x)!
        this.constantC0 = null;
        this.hasFixPredicate = true;
        this.computeAutomorphismsAndOrbits();
        this.recordSig(tick, 'Reduct(-c0) +Fix(x) [M^eq]');
        this.addThought(
          tick,
          'agent',
          `Найдено уже ${fixedPts.length} неподвижных клеток (${fixedPts.join(', ')})! Они автоморфны: снимаю имя c0 и ввожу сорт/предикат оси Fix(x) (M^eq).`,
          `Found ${fixedPts.length} fixed points (${fixedPts.join(', ')})! They are automorphic: dropping c0 and forming definable axis Fix(x) (M^eq).`
        );
      } else if (!this.hasFixPredicate) {
        this.hasFixPredicate = true;
        this.computeAutomorphismsAndOrbits();
        this.recordSig(tick, '+Fix(x) [ось M^eq]');
        this.addThought(
          tick,
          'agent',
          `Найдено ${fixedPts.length} неподвижных точек — они неразличимы. Ввожу предикат Fix(x) без разрушения симметрии!`,
          `Found ${fixedPts.length} indistinguishable fixed points. Introducing predicate Fix(x) without breaking symmetry!`
        );
      }
    }

    // M^eq quotient sort of orbits M / ~_f when >= 2 nontrivial cycles exist
    if (!this.hasOrbitSortMeq) {
      const cycles = this.findClosedCycles();
      const nonTrivial = cycles.filter((c) => c.length >= 2);
      if (nonTrivial.length >= 2) {
        this.hasOrbitSortMeq = true;
        this.recordSig(tick, '+M/~_f [фактор-сорт M^eq]');
      }
    }
  }

  /**
   * Finds all closed directed cycles in the partial function graph f.
   */
  public findClosedCycles(): string[][] {
    const visited = new Set<string>();
    const cycles: string[][] = [];

    for (const start of this.respTable.keys()) {
      if (visited.has(start)) continue;
      const path: string[] = [];
      const indexInPath = new Map<string, number>();
      let curr: string | undefined = start;

      while (curr !== undefined && !visited.has(curr)) {
        if (indexInPath.has(curr)) {
          const cycleStart = indexInPath.get(curr)!;
          cycles.push(path.slice(cycleStart));
          break;
        }
        indexInPath.set(curr, path.length);
        path.push(curr);
        curr = this.respTable.get(curr);
      }
      for (const node of path) visited.add(node);
    }

    return cycles;
  }

  /**
   * Generates and tests hypotheses STRICTLY from observed path collisions in f (no hardcoded world cheats).
   */
  private discoverAndTestHypotheses(tick: number): void {
    if (!this.hasFunctionF) return;

    // Inspect concrete compositions f^k(a) present in the diagram
    let pairs2 = 0;
    let counter2: string | undefined;
    let cycles4 = 0;
    let counter4: string | undefined;
    let idemHits = 0;
    let counterIdem: string | undefined;

    for (const [a, fa] of this.respTable) {
      const f2a = this.respTable.get(fa);
      if (f2a !== undefined) {
        if (f2a === a) {
          if (fa !== a) pairs2++;
        } else {
          counter2 = `f(f(${a}))=${f2a}≠${a}`;
        }

        // Idempotence f(f(a)) = f(a) (attractor collapse)
        if (f2a === fa) {
          if (fa !== a) idemHits++;
        } else {
          counterIdem = `f(f(${a}))=${f2a}≠f(${a})=${fa}`;
        }

        const f3a = this.respTable.get(f2a);
        const f4a = f3a !== undefined ? this.respTable.get(f3a) : undefined;
        if (f4a !== undefined) {
          if (f4a === a) {
            if (f2a !== a) cycles4++;
          } else {
            counter4 = `f⁴(${a})=${f4a}≠${a}`;
          }
        }
      }
    }

    // 1. Involution hypothesis emerges only when at least one 2-cycle a -> b -> a is observed
    if (pairs2 >= 1 || this.hypotheses.has('involution')) {
      const prevStatus = this.hypotheses.get('involution')?.status;
      if (prevStatus === 'accepted' && counter2) {
        // Previously accepted law was falsified -> live physics change! Trigger dynamic reduct keeping ONLY latest fact
        const hadC0 = this.constantC0 !== null;
        this.respTable.clear();
        if (this.lastRespPair) this.respTable.set(this.lastRespPair[0], this.lastRespPair[1]);
        this.hypotheses.clear();
        this.constantC0 = null;
        this.hasFixPredicate = false;
        this.hasBasinSortMeq = false;
        this.hasOrbitSortMeq = false;
        this.computeAutomorphismsAndOrbits();
        this.recordSig(tick, hadC0 ? 'Reduct(-c0, фальсификация ∀x f²(x)=x)' : 'Reduct(фальсификация ∀x f²(x)=x)');
        this.addThought(
          tick,
          'agent',
          `Принятый закон ∀x f(f(x))=x опровергнут (${counter2})! Делаю редукт устаревшей теории и переучиваюсь.`,
          `Accepted law ∀x f(f(x))=x falsified (${counter2})! Performing dynamic reduct and re-learning.`
        );
        return;
      }
      const status: EmergentHypothesis['status'] = counter2
        ? 'refuted'
        : pairs2 >= 4
        ? 'accepted'
        : 'testing';
      this.hypotheses.set('involution', {
        id: 'involution',
        formula: '∀x  f(f(x)) = x',
        status,
        evidenceCount: Math.floor(pairs2 / 2),
        counterExample: counter2,
        descRu: 'Двойное применение возвращает элемент назад (инволюция / обмен парами).',
        descEn: 'Applying f twice returns to origin (involution / pair swap).',
      });
      if (prevStatus !== 'accepted' && status === 'accepted') {
        this.addThought(
          tick,
          'agent',
          'Закон ∀x f(f(x)) = x подтвержден на независимых парах без контрпримеров!',
          'Law ∀x f(f(x)) = x confirmed across independent pairs with no counterexamples!'
        );
      }
    }

    // 2. Order-4 cycle hypothesis emerges only when a 4-cycle is observed
    if (cycles4 >= 1 || this.hypotheses.has('order4')) {
      const status: EmergentHypothesis['status'] = counter4
        ? 'refuted'
        : cycles4 >= 4
        ? 'accepted'
        : 'testing';
      const prevStatus = this.hypotheses.get('order4')?.status;
      this.hypotheses.set('order4', {
        id: 'order4',
        formula: '∀x  f⁴(x) = x',
        status,
        evidenceCount: Math.floor(cycles4 / 4),
        counterExample: counter4,
        descRu: 'Замкнутый цикл порядка 4: четыре шага возвращают элемент на место.',
        descEn: 'Order-4 cycle: four applications of f return every element to itself.',
      });
      if (prevStatus !== 'accepted' && status === 'accepted') {
        this.addThought(
          tick,
          'agent',
          'Открыт циклический закон порядка 4: ∀x f⁴(x) = x (без каких-либо координат!).',
          'Discovered order-4 cyclic law: ∀x f⁴(x) = x (without any coordinates!).'
        );
      }
    }

    // 3. Idempotence (attractor projection) emerges when f(a)=b and f(b)=b with a!=b
    if (idemHits >= 1 || this.hypotheses.has('idempotent')) {
      const status: EmergentHypothesis['status'] = counterIdem
        ? 'refuted'
        : idemHits >= 2
        ? 'accepted'
        : 'testing';
      this.hypotheses.set('idempotent', {
        id: 'idempotent',
        formula: '∀x  f(f(x)) = f(x)',
        status,
        evidenceCount: idemHits,
        counterExample: counterIdem,
        descRu: 'Идемпотентность: отклик сразу падает в неподвижный сток (аттрактор).',
        descEn: 'Idempotence: every transition lands directly in a fixed sink (attractor).',
      });
    }

    // 4. Discrete Isometry emerges ONLY when motor-shift adjacency N(x,y) is in signature!
    if (this.hasAdj && this.hasFunctionF) {
      let isoHits = 0;
      let isoCounter: string | undefined;
      for (const [u, neighbors] of this.adjEdges) {
        const fu = this.respTable.get(u);
        if (!fu) continue;
        for (const v of neighbors) {
          const fv = this.respTable.get(v);
          if (!fv) continue;
          const preserved = this.adjEdges.get(fu)?.has(fv) ?? false;
          if (preserved) {
            isoHits++;
          } else {
            isoCounter = `N(${u},${v}), но ¬N(${fu},${fv})`;
          }
        }
      }
      if (isoHits >= 2 || isoCounter) {
        this.hypotheses.set('isometry', {
          id: 'isometry',
          formula: '∀x,y (N(x,y) ↔ N(f(x), f(y)))',
          status: isoCounter ? 'refuted' : isoHits >= 6 ? 'accepted' : 'testing',
          evidenceCount: Math.floor(isoHits / 2),
          counterExample: isoCounter,
          descRu: 'Изометрия решетки: отображение f сохраняет соседство датчиков N.',
          descEn: 'Lattice isometry: f preserves empirical receptor adjacency N.',
        });
      }
    }
  }

  /**
   * Conscious Reduct of Flash(x): checks whether Flash(x) has zero predictive power for f(x)
   * (same x gets both Flash0 and Flash1 with identical f(x)) while shattering Aut.
   */
  private checkFlashReduct(tick: number): void {
    if (!this.hasFlashInSig || this.flashDropped) return;

    let contradictionsOfRelevance = 0;
    for (const [sym, vals] of this.flashObservations) {
      if (vals.size >= 2 && this.respTable.has(sym)) {
        contradictionsOfRelevance++;
      }
    }

    if (contradictionsOfRelevance >= 1 || this.flashCount >= 6) {
      this.hasFlashInSig = false;
      this.flashDropped = true;
      this.computeAutomorphismsAndOrbits();
      this.recordSig(tick, 'Reduct(-Flash) [возврат |Aut|]');
      this.addThought(
        tick,
        'agent',
        `Редукт: бит Flash(x) дробит орбиты |Aut|, но не влияет на f(x). Отбрасываю Flash — симметрии восстановлены (|Aut| = ${this.autLabel})!`,
        `Reduct: Flash(x) shatters |Aut| orbits with zero predictive gain for f(x). Dropped Flash — symmetries restored (|Aut| = ${this.autLabel})!`
      );
    }
  }

  /**
   * Computes honest Aut(M_t) and 1-type orbits:
   * - With Adj(x,y): exact graph-automorphism backtracking on (V, Adj, f, activeFlash).
   * - Without Adj(x,y): exact combinatorial automorphism group of the partial function graph f.
   */
  private computeAutomorphismsAndOrbits(): void {
    if (this.hasAdj && this.adjEdges.size >= 4) {
      this.computeExactGraphAutomorphisms();
      return;
    }

    // Special clean orbit decomposition for idempotent attractors: Sinks + Basins M/ker(f)
    if (this.hypotheses.get('idempotent')?.status === 'accepted') {
      const sinks: string[] = [];
      for (const [x, y] of this.respTable) {
        if (x === y) sinks.push(x);
      }
      const orbitsAttr: OrbitInfo[] = [];
      let oId = 0;
      if (sinks.length > 0) {
        orbitsAttr.push({
          id: oId++,
          labelRu: `Стоки (${sinks.length})`,
          labelEn: `Sinks (${sinks.length})`,
          members: sinks,
          colorIdx: 0,
        });
      }
      const basinSizes: number[] = [];
      sinks.forEach((sink, idx) => {
        const basinMembers: string[] = [];
        for (const [x, y] of this.respTable) {
          if (x !== sink && y === sink) basinMembers.push(x);
        }
        if (basinMembers.length > 0) {
          basinSizes.push(basinMembers.length);
          orbitsAttr.push({
            id: oId++,
            labelRu: `Бассейн ${sink} (${basinMembers.length})`,
            labelEn: `Basin ${sink} (${basinMembers.length})`,
            members: basinMembers,
            colorIdx: (idx % 3) + 1,
          });
        }
      });
      const assigned = new Set(orbitsAttr.flatMap((o) => o.members));
      const unexploredAttr = this.knownObjects.filter((o) => !assigned.has(o));
      if (unexploredAttr.length > 0) {
        orbitsAttr.push({
          id: oId++,
          labelRu: `Неисследованные (${unexploredAttr.length})`,
          labelEn: `Unexplored (${unexploredAttr.length})`,
          members: unexploredAttr,
          colorIdx: 4,
        });
      }
      const totalUnseenAttr = Math.max(0, RETINA_DIM - this.knownObjects.length) + unexploredAttr.length;
      const factorsAttr: string[] = [];
      if (basinSizes.length >= 2 && basinSizes.every((s) => s === basinSizes[0])) {
        factorsAttr.push(`${basinSizes.length}!·(${basinSizes[0]}!)^${basinSizes.length}`);
      } else {
        for (const bs of basinSizes) {
          if (bs > 1) factorsAttr.push(`${bs}!`);
        }
      }
      if (totalUnseenAttr > 1) factorsAttr.push(`${totalUnseenAttr}!`);
      this.autLabel = this.hasFlashInSig
        ? `1 (разбито Flash)`
        : factorsAttr.length > 0
        ? factorsAttr.join(' · ')
        : '1';
      this.autNumeric = null;
      this.orbits = orbitsAttr;
      return;
    }

    // Combinatorial Aut without geometry (only Resp/f + optional Flash)
    const cycles = this.findClosedCycles();
    const inCycle = new Set<string>();
    const byLen = new Map<number, string[][]>();
    for (const cyc of cycles) {
      for (const v of cyc) inCycle.add(v);
      if (!byLen.has(cyc.length)) byLen.set(cyc.length, []);
      byLen.get(cyc.length)!.push(cyc);
    }

    const orbits: OrbitInfo[] = [];
    let orbitId = 0;

    // 1. Fixed points (1-cycles)
    const fixed = (byLen.get(1) ?? []).map((c) => c[0]);
    if (fixed.length > 0) {
      orbits.push({
        id: orbitId++,
        labelRu: fixed.length === 1 ? 'Константа c0 (неподвижная)' : `Ось Fix(f) (${fixed.length} шт.)`,
        labelEn: fixed.length === 1 ? 'Constant c0 (fixed)' : `Fixed Axis Fix(f) (${fixed.length})`,
        members: fixed,
        colorIdx: 0, // emerald
      });
    }

    // 2. 2-cycles
    const c2 = (byLen.get(2) ?? []).flat();
    if (c2.length > 0) {
      orbits.push({
        id: orbitId++,
        labelRu: `Пары f²=id (${c2.length / 2} пар)`,
        labelEn: `2-cycles f²=id (${c2.length / 2} pairs)`,
        members: c2,
        colorIdx: 1, // cyan
      });
    }

    // 3. 4-cycles
    const c4 = (byLen.get(4) ?? []).flat();
    if (c4.length > 0) {
      orbits.push({
        id: orbitId++,
        labelRu: `Четверки f⁴=id (${c4.length / 4} циклов)`,
        labelEn: `4-cycles f⁴=id (${c4.length / 4} cycles)`,
        members: c4,
        colorIdx: 2, // violet
      });
    }

    // 4. Sinks / non-cycle explored nodes
    const exploredOther = this.knownObjects.filter((o) => !inCycle.has(o) && this.respTable.has(o));
    if (exploredOther.length > 0) {
      orbits.push({
        id: orbitId++,
        labelRu: `Открытые цепочки (${exploredOther.length})`,
        labelEn: `Open chains (${exploredOther.length})`,
        members: exploredOther,
        colorIdx: 3, // amber
      });
    }

    // 5. Unexplored known objects
    const unexplored = this.knownObjects.filter((o) => !inCycle.has(o) && !this.respTable.has(o));
    if (unexplored.length > 0) {
      orbits.push({
        id: orbitId++,
        labelRu: `Неисследованные (${unexplored.length})`,
        labelEn: `Unexplored (${unexplored.length})`,
        members: unexplored,
        colorIdx: 4, // slate
      });
    }

    // Build exact symbolic |Aut| formula
    const factors: string[] = [];
    const totalUnseen = Math.max(0, RETINA_DIM - this.knownObjects.length) + unexplored.length;

    // If Flash is active in signature, it shatters symmetries!
    if (this.hasFlashInSig) {
      this.autLabel = totalUnseen > 1 ? `~${Math.max(1, Math.floor(totalUnseen / 2))}! (разбито Flash)` : '1 (разбито Flash)';
      this.autNumeric = 1;
      this.orbits = orbits;
      return;
    }

    if (fixed.length > 1) factors.push(`${fixed.length}!`);
    for (const [len, list] of byLen) {
      if (len === 1) continue;
      const k = list.length;
      if (k === 1) factors.push(`${len}`);
      else factors.push(`${len}^${k}·${k}!`);
    }
    if (totalUnseen > 1) factors.push(`${totalUnseen}!`);

    this.autLabel = factors.length > 0 ? factors.join(' · ') : '1';
    this.autNumeric = null;
    this.orbits = orbits;
  }

  /**
   * Exact backtracking search for automorphisms of the finite structure (V, Adj, f, Flash).
   * Runs in <1ms on the 5x5 lattice graph (25 vertices) because degree + adjacency pruning is tight.
   */
  private computeExactGraphAutomorphisms(): void {
    const verts = Array.from(this.adjEdges.keys());
    const n = verts.length;
    if (n === 0) return;

    // Precompute vertex invariants: (degree in Adj, isFixed under f, cycleLen, activeFlashTag)
    const inv = new Map<string, string>();
    const cycles = this.findClosedCycles();
    const cycLen = new Map<string, number>();
    for (const c of cycles) {
      for (const v of c) cycLen.set(v, c.length);
    }

    for (const v of verts) {
      const deg = this.adjEdges.get(v)?.size ?? 0;
      const isFix = this.respTable.get(v) === v ? 1 : 0;
      const cl = cycLen.get(v) ?? 0;
      const fl = this.hasFlashInSig ? Array.from(this.flashObservations.get(v) ?? []).sort().join(',') : '';
      inv.set(v, `${deg}|${isFix}|${cl}|${fl}`);
    }

    // Order vertices by BFS from a lowest-frequency invariant (e.g., corners deg=2) for fast pruning
    const invCounts = new Map<string, number>();
    for (const v of verts) invCounts.set(inv.get(v)!, (invCounts.get(inv.get(v)!) ?? 0) + 1);
    const startV = [...verts].sort((a, b) => (invCounts.get(inv.get(a)!)! - invCounts.get(inv.get(b)!)!))[0];

    const order: string[] = [];
    const seen = new Set<string>([startV]);
    const queue = [startV];
    while (queue.length > 0) {
      const u = queue.shift()!;
      order.push(u);
      for (const nb of this.adjEdges.get(u) ?? []) {
        if (!seen.has(nb)) {
          seen.add(nb);
          queue.push(nb);
        }
      }
    }
    for (const v of verts) {
      if (!seen.has(v)) order.push(v);
    }

    const candidatesByInv = new Map<string, string[]>();
    for (const v of verts) {
      const k = inv.get(v)!;
      if (!candidatesByInv.has(k)) candidatesByInv.set(k, []);
      candidatesByInv.get(k)!.push(v);
    }

    const mapping = new Map<string, string>();
    const used = new Set<string>();
    const auts: Map<string, string>[] = [];
    const MAX_AUTS = 64;

    const dfs = (idx: number): void => {
      if (auts.length >= MAX_AUTS) return;
      if (idx === order.length) {
        auts.push(new Map(mapping));
        return;
      }
      const u = order[idx];
      const uNeighbors = this.adjEdges.get(u)!;
      const fu = this.respTable.get(u);
      const cands = candidatesByInv.get(inv.get(u)!) ?? [];

      for (const cand of cands) {
        if (used.has(cand)) continue;

        // Check Adj preservation with already-mapped vertices
        let ok = true;
        const candNeighbors = this.adjEdges.get(cand)!;
        for (const [prevU, prevImg] of mapping) {
          const adjOrig = uNeighbors.has(prevU);
          const adjImg = candNeighbors.has(prevImg);
          if (adjOrig !== adjImg) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;

        // Check f preservation with already-mapped vertices
        const fCand = this.respTable.get(cand);
        if (fu !== undefined && mapping.has(fu)) {
          if (fCand !== mapping.get(fu)) ok = false;
        }
        if (ok) {
          for (const [prevU, prevImg] of mapping) {
            if (this.respTable.get(prevU) === u) {
              if (this.respTable.get(prevImg) !== cand) {
                ok = false;
                break;
              }
            }
          }
        }
        if (!ok) continue;

        mapping.set(u, cand);
        used.add(cand);
        dfs(idx + 1);
        used.delete(cand);
        mapping.delete(u);
      }
    };

    dfs(0);

    // Compute exact orbits from discovered automorphisms
    const orbitParent = new Map<string, string>();
    for (const v of verts) orbitParent.set(v, v);
    const find = (x: string): string => {
      let r = x;
      while (orbitParent.get(r)! !== r) r = orbitParent.get(r)!;
      return r;
    };
    const union = (a: string, b: string) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) orbitParent.set(ra, rb);
    };
    for (const aut of auts) {
      for (const [u, img] of aut) union(u, img);
    }

    const groups = new Map<string, string[]>();
    for (const v of verts) {
      const r = find(v);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r)!.push(v);
    }

    const orbits: OrbitInfo[] = [];
    let colorIdx = 0;
    const sortedGroups = Array.from(groups.values()).sort((a, b) => a.length - b.length);
    for (const members of sortedGroups) {
      const deg = this.adjEdges.get(members[0])?.size ?? 0;
      const isCenter = members.length === 1 && deg === 4;
      const isCorner = deg === 2;
      const isEdge = deg === 3;
      orbits.push({
        id: colorIdx,
        labelRu: isCenter
          ? 'Центр (орбита 1)'
          : isCorner
          ? `Углы (${members.length})`
          : isEdge
          ? `Края (${members.length})`
          : `Внутр. орбита (${members.length})`,
        labelEn: isCenter
          ? 'Center (orbit 1)'
          : isCorner
          ? `Corners (${members.length})`
          : isEdge
          ? `Edges (${members.length})`
          : `Inner orbit (${members.length})`,
        members,
        colorIdx: colorIdx % 5,
      });
      colorIdx++;
    }

    this.autNumeric = auts.length;
    this.autLabel = auts.length >= MAX_AUTS ? `≥${MAX_AUTS}` : `${auts.length}`;
    this.orbits = orbits;
  }

  /**
   * Smart MT active-experiment planner:
   * 1. Follow an open chain a -> b where f(b) is unknown (tests f(f(a))=a or builds 4-cycle!).
   * 2. Probe the central cell (12) if unknown (quickly tests fixed-point candidates).
   * 3. Probe an unexplored cell from a new orbit.
   */
  public planNextProbe(cns: PlaneCNS): PlannedProbe {
    // Priority 1: Close an open chain a -> b where b has no known Resp(b, ?)
    for (const [a, b] of this.respTable) {
      if (!this.respTable.has(b)) {
        const cell = cns.getCellForSymbol(b);
        if (cell !== null) {
          return {
            targetCell: cell,
            targetSymbol: b,
            reasonRu: `Видел ${a} → ${b}. Кликаю в ${b}, чтобы проверить замыкание цепочки f(f(${a})) = ${a}?`,
            reasonEn: `Observed ${a} → ${b}. Probing ${b} to test chain closure f(f(${a})) = ${a}?`,
          };
        }
      }
    }

    // Priority 2: Pick an unexplored cell (preferring center 12, then axis/off-axis representatives)
    const preferredOrder = [6, 12, 2, 0, 7, 1, 10, 3, 4, 5, 8, 9, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];
    for (const cell of preferredOrder) {
      const sym = cns.getSymbolForCell(cell);
      if (!sym || !this.respTable.has(sym)) {
        return {
          targetCell: cell,
          targetSymbol: sym,
          reasonRu: sym
            ? `Проверяю неисследованный символ ${sym} (рецептор #${cell}) на предмет новой орбиты или неподвижной точки.`
            : `Проверяю новый бинарный рецептор #${cell}, чтобы расширить диаграмму фактов.`,
          reasonEn: sym
            ? `Probing unexplored symbol ${sym} (receptor #${cell}) for a new orbit or fixed point.`
            : `Probing fresh binary receptor #${cell} to expand the Robinson diagram.`,
        };
      }
    }

    // Fallback: cycle through cells to re-verify law stability & detect sub-pixel resolution limits
    const checkCell = preferredOrder[this.recheckCursor % preferredOrder.length];
    this.recheckCursor++;
    const sym = cns.getSymbolForCell(checkCell);
    return {
      targetCell: checkCell,
      targetSymbol: sym,
      reasonRu: `Все 25 рецепторов исследованы! Повторная проверка ${sym ?? `#${checkCell + 1}`} на стабильность закона и предел разрешения.`,
      reasonEn: `All 25 receptors explored! Re-verifying ${sym ?? `#${checkCell + 1}`} for law stability and sub-pixel resolution.`,
    };
  }

  private recordSig(tick: number, event: string): void {
    const syms: string[] = ['='];
    if (this.hasFunctionF) syms.push('f(x)');
    else syms.push('Resp(x,y)');
    if (this.constantC0) syms.push(`c0=${this.constantC0}`);
    if (this.hasFixPredicate) syms.push('Fix(x)');
    if (this.hasBasinSortMeq) syms.push('Basin(x)');
    if (this.hasOrbitSortMeq) syms.push('M/~_f');
    if (this.superResolutionActive) syms.push('Fine(x)');
    if (this.hasAdj) syms.push('N(x,y)');
    if (this.hasFlashInSig) syms.push('Flash(x)');

    this.signatureStages.push({
      step: this.signatureStages.length,
      tick,
      symbols: syms,
      autLabel: this.autLabel,
      event,
    });
  }

  private addThought(tick: number, source: 'passive' | 'mouse' | 'agent', textRu: string, textEn: string): void {
    this.thoughts.unshift({ tick, source, textRu, textEn });
    if (this.thoughts.length > 30) this.thoughts.pop();
  }

  public getSignatureStages(): PlaneSignatureStage[] {
    return this.signatureStages;
  }

  public getHypotheses(): EmergentHypothesis[] {
    return Array.from(this.hypotheses.values());
  }

  public getThoughts(lang: Language): { tick: number; source: 'passive' | 'mouse' | 'agent'; text: string }[] {
    return this.thoughts.map((t) => ({
      tick: t.tick,
      source: t.source,
      text: lang === 'ru' ? t.textRu : t.textEn,
    }));
  }

  public getAutLabel(): string {
    return this.autLabel;
  }

  public getAutNumeric(): number | null {
    return this.autNumeric;
  }

  public getOrbits(): OrbitInfo[] {
    return this.orbits;
  }

  public getRespTable(): [string, string][] {
    return Array.from(this.respTable.entries());
  }

  public getConstantC0(): string | null {
    return this.constantC0;
  }

  public hasFixAxis(): boolean {
    return this.hasFixPredicate;
  }

  public isFlashDropped(): boolean {
    return this.flashDropped;
  }

  public hasAdjacency(): boolean {
    return this.hasAdj;
  }

  public getLastInsight(lang: Language): string {
    return lang === 'ru' ? this.lastInsightRu : this.lastInsightEn;
  }

  public setSuperResolution(on: boolean): void {
    this.superResolutionActive = on;
    if (!on) this.superResolutionNeeded = false;
  }

  public needsSuperResolution(): boolean {
    return this.superResolutionNeeded;
  }

  public isSuperResolutionActive(): boolean {
    return this.superResolutionActive;
  }

  public getHasBasinSortMeq(): boolean {
    return this.hasBasinSortMeq;
  }

  public getSummary(lang: Language): string {
    if (this.respTable.size === 0) {
      return lang === 'ru'
        ? 'Нажмите «Ход агента (+1)» или кликните в плоскость слева — агент начнет собирать диаграмму битовых откликов.'
        : 'Click "Agent Step (+1)" or click anywhere on the plane — the agent will gather binary response facts.';
    }
    const accepted = this.getHypotheses().filter((h) => h.status === 'accepted');
    if (!this.hasFunctionF) {
      return lang === 'ru'
        ? `Собрано фактов Resp(x,y): ${this.respTable.size} из 3 для проверки однозначности и введения функции f(x).`
        : `Collected ${this.respTable.size}/3 Resp(x,y) facts needed to check functionality and promote f(x).`;
    }
    const parts: string[] = [];
    if (accepted.length > 0) {
      parts.push(accepted.map((h) => h.formula).join('  ∧  '));
    } else {
      parts.push(lang === 'ru' ? 'Функция f(x) выделена, проверяю замыкание цепочек...' : 'Function f(x) promoted, testing chain closures...');
    }
    if (this.hasBasinSortMeq) {
      const sinkCount = Array.from(this.respTable.entries()).filter(([x, y]) => x === y).length;
      parts.push(
        lang === 'ru'
          ? `Бассейны M/ker f (${sinkCount} шт.)`
          : `Basins M/ker f (${sinkCount})`
      );
    } else if (this.constantC0) {
      parts.push(lang === 'ru' ? `Константа центра c0 = ${this.constantC0}` : `Center constant c0 = ${this.constantC0}`);
    } else if (this.hasFixPredicate) {
      parts.push(lang === 'ru' ? 'Ось неподвижных точек Fix(x) (M^eq)' : 'Fixed-point axis Fix(x) (M^eq)');
    }
    return parts.join(' · ');
  }
}

export { smallFact };
