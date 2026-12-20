import { Language } from './types';
import { SeededRNG } from './world';

export type FiniteWorldType = 'Z4' | 'F4';
export type ReceptorHorizon = 'full_4' | 'window_2';

export interface FiniteConfig {
  worldType: FiniteWorldType;
  noiseFeature: boolean; // optional useless parity/color tag for reduct demo
  horizon?: ReceptorHorizon; // 'full_4' covers whole universe; 'window_2' sees only 2 elements at a time
  seed: number;
}

export interface ReceptorTapeFrame {
  tick: number;
  channelBit: 0 | 1; // 0 = прибор F₁, 1 = прибор F₂ (neutral channel bit!)
  slotA: number[]; // 4-bit one-hot vector from the receptor tape
  slotB: number[];
  slotOut: number[];
  noiseBit: 0 | 1 | null;
  windowOffset: number;
  windowWidth: number;
  /** Visible universe elements inside the current receptor window */
  visibleIndices: number[];
}

export type FiniteHypothesisId =
  | 'comm_add'
  | 'assoc_f1'
  | 'idempotent_f1'
  | 'char_2'
  | 'comm_mul'
  | 'zero_divisor'
  | 'field_inverse'
  | 'dist_f2_f1';

export interface FiniteHypothesis {
  id: FiniteHypothesisId;
  requiredSig: string[]; // symbols required in Σ_t before schema can be activated from the library
  category: 'single_op' | 'two_ops';
  formula: string;
  status: 'locked' | 'candidate' | 'testing' | 'accepted' | 'refuted';
  witness?: string;
  descRu: string;
  descEn: string;
}

export interface FinitePlannedStep {
  op: '+' | '*';
  a: string;
  b: string;
  reasonRu: string;
  reasonEn: string;
}

export interface FiniteSigStage {
  step: number;
  tick: number;
  event: string;
  autSize: number;
  dclSize: number;
}

export interface FiniteTickLog {
  tick: number;
  query: string;
  result: string;
  autSize: number;
  noteRu: string;
  noteEn: string;
}

const SYMBOLS = ['e1', 'e2', 'e3', 'e4'] as const;

// All 24 permutations of [0, 1, 2, 3]
function generateS4(): number[][] {
  const perms: number[][] = [];
  const arr = [0, 1, 2, 3];
  const permute = (k: number) => {
    if (k === 4) {
      perms.push([...arr]);
      return;
    }
    for (let i = k; i < 4; i++) {
      [arr[k], arr[i]] = [arr[i], arr[k]];
      permute(k + 1);
      [arr[k], arr[i]] = [arr[i], arr[k]];
    }
  };
  permute(0);
  return perms;
}

const S4_PERMS = generateS4();

function formatPermutation(perm: number[]): string {
  const visited = [false, false, false, false];
  const cycles: string[] = [];
  for (let i = 0; i < 4; i++) {
    if (visited[i] || perm[i] === i) {
      visited[i] = true;
      continue;
    }
    const cyc: string[] = [];
    let cur = i;
    while (!visited[cur]) {
      visited[cur] = true;
      cyc.push(SYMBOLS[cur]);
      cur = perm[cur];
    }
    cycles.push(`(${cyc.join(' → ')})`);
  }
  return cycles.length === 0 ? 'id' : cycles.join(' ');
}

/**
 * Finite 4-element Universe (Z/4Z vs Galois Field F4):
 * Completely decidable theory, finite carrier of size 4, exact S4 automorphism enumeration,
 * and active separation via zero-divisors: ∃x ≠ c0 (x · x = c0).
 */
export class FiniteAlgebraLabEngine {
  private config: FiniteConfig;
  private rng: SeededRNG;
  // Bijection: agent symbol index (0..3) -> true algebraic value (0..3)
  private symToTrue: number[] = [0, 1, 2, 3];
  private trueToSym: number[] = [0, 1, 2, 3];

  // Discovered Cayley tables in agent symbols: addTable[i][j] = k (or null if unknown)
  private addTable: (number | null)[][] = Array.from({ length: 4 }, () => [null, null, null, null]);
  private mulTable: (number | null)[][] = Array.from({ length: 4 }, () => [null, null, null, null]);

  private c0Idx: number | null = null;
  private c1Idx: number | null = null;

  private noiseTag: (number | null)[] = [null, null, null, null];
  private noiseInSig = false;
  private noiseDropped = false;
  private noiseTicks = 0;

  private autsFull: number[][] = S4_PERMS;
  private autsAddOnly: number[][] = S4_PERMS;
  private orbits: string[][] = [[...SYMBOLS]];
  private dclElements: string[] = [];

  private hypotheses: Map<FiniteHypothesisId, FiniteHypothesis> = new Map();
  private sigHistory: FiniteSigStage[] = [
    { step: 0, tick: 0, event: 'Σ₀ = { = } (лента 4 бит)', autSize: 24, dclSize: 0 },
  ];
  private logs: FiniteTickLog[] = [];
  private tickCount = 0;
  private lastFrame: ReceptorTapeFrame | null = null;
  private windowOffset = 0;
  private hasF1 = false;
  private hasF2 = false;

  constructor(config: FiniteConfig) {
    this.config = { ...config };
    this.rng = new SeededRNG(config.seed);

    // Random hidden permutation so O0..O3 do NOT trivially correspond to 0, 1, 2, 3
    const order = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = this.rng.nextInt(0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    this.symToTrue = order;
    for (let i = 0; i < 4; i++) {
      this.trueToSym[order[i]] = i;
    }

    this.initHypotheses();
    this.recomputeAutomorphisms();
  }

  private initHypotheses(): void {
    // Generic signature-matched axiom library (neutral F₁, F₂ terminology — NO ring/field spoilers before proof!)
    const list: FiniteHypothesis[] = [
      {
        id: 'comm_add',
        requiredSig: ['F1'],
        category: 'single_op',
        formula: '∀x,y  F₁(x, y) = F₁(y, x)',
        status: 'locked',
        descRu: 'Библиотека {F₁}: коммутативность операции F₁.',
        descEn: 'Library {F₁}: commutativity of operation F₁.',
      },
      {
        id: 'assoc_f1',
        requiredSig: ['F1'],
        category: 'single_op',
        formula: '∀x,y,z  F₁(F₁(x,y), z) = F₁(x, F₁(y,z))',
        status: 'locked',
        descRu: 'Библиотека {F₁}: ассоциативность (проверка на полугруппу).',
        descEn: 'Library {F₁}: associativity (semigroup test).',
      },
      {
        id: 'idempotent_f1',
        requiredSig: ['F1'],
        category: 'single_op',
        formula: '∀x  F₁(x, x) = x',
        status: 'locked',
        descRu: 'Библиотека {F₁}: идемпотентность (отсеивает решетки и булевы операции).',
        descEn: 'Library {F₁}: idempotence (screens for lattices / meet-join ops).',
      },
      {
        id: 'char_2',
        requiredSig: ['F1', 'c0'],
        category: 'single_op',
        formula: '∀x  F₁(x, x) = c₀',
        status: 'locked',
        descRu: 'Библиотека {F₁, c₀}: диагональ F₁ схлопывается в нейтральный c₀ (инволютивный случай).',
        descEn: 'Library {F₁, c₀}: F₁ diagonal collapses to neutral c₀ (order-2 / char 2).',
      },
      {
        id: 'comm_mul',
        requiredSig: ['F2'],
        category: 'two_ops',
        formula: '∀x,y  F₂(x, y) = F₂(y, x)',
        status: 'locked',
        descRu: 'Библиотека {F₂}: коммутативность второй операции F₂.',
        descEn: 'Library {F₂}: commutativity of second operation F₂.',
      },
      {
        id: 'zero_divisor',
        requiredSig: ['F2', 'c0'],
        category: 'two_ops',
        formula: '∃x (x ≠ c₀ ∧ F₂(x, x) = c₀)',
        status: 'locked',
        descRu: 'Библиотека {F₂, c₀}: ненулевой элемент с F₂-квадратом в c₀ (нильпотент / делитель нуля).',
        descEn: 'Library {F₂, c₀}: nonzero element whose F₂-square equals c₀ (nilpotent / zero divisor).',
      },
      {
        id: 'field_inverse',
        requiredSig: ['F2', 'c0', 'c1'],
        category: 'two_ops',
        formula: '∀x (x ≠ c₀ → ∃y F₂(x, y) = c₁)',
        status: 'locked',
        descRu: 'Библиотека {F₂, c₀, c₁}: обратимость всех x ≠ c₀ относительно единицы c₁.',
        descEn: 'Library {F₂, c₀, c₁}: invertibility of all x ≠ c₀ w.r.t. unit c₁.',
      },
      {
        id: 'dist_f2_f1',
        requiredSig: ['F1', 'F2'],
        category: 'two_ops',
        formula: '∀x,y,z  F₂(x, F₁(y,z)) = F₁(F₂(x,y), F₂(x,z))',
        status: 'locked',
        descRu: 'Библиотека {F₁, F₂}: дистрибутивность F₂ относительно F₁.',
        descEn: 'Library {F₁, F₂}: distributivity of F₂ over F₁.',
      },
    ];
    for (const h of list) this.hypotheses.set(h.id, h);
  }

  public getHorizon(): ReceptorHorizon {
    return this.config.horizon ?? 'full_4';
  }

  public getWindowWidth(): number {
    return this.getHorizon() === 'window_2' ? 2 : 4;
  }

  public getWindowOffset(): number {
    return this.getHorizon() === 'window_2' ? this.windowOffset : 0;
  }

  public getVisibleIndices(): number[] {
    const w = this.getWindowWidth();
    const off = this.getWindowOffset();
    const out: number[] = [];
    for (let k = off; k < Math.min(4, off + w); k++) out.push(k);
    return out;
  }

  public shiftWindow(delta: number): void {
    const w = this.getWindowWidth();
    const maxOff = 4 - w;
    this.windowOffset = Math.max(0, Math.min(maxOff, this.windowOffset + delta));
  }

  public getLastFrame(): ReceptorTapeFrame | null {
    return this.lastFrame;
  }

  public getActiveSignatureSymbols(): string[] {
    const syms: string[] = ['='];
    if (this.hasF1) syms.push('F1');
    if (this.hasF2) syms.push('F2');
    if (this.c0Idx !== null) syms.push('c0');
    if (this.c1Idx !== null) syms.push('c1');
    if (this.noiseInSig) syms.push('Tag');
    return syms;
  }

  public getClassificationVerdict(lang: Language): {
    label: string;
    detail: string;
    kind: 'pending' | 'z4' | 'f4';
  } {
    const zd = this.hypotheses.get('zero_divisor')!;
    const fi = this.hypotheses.get('field_inverse')!;
    const c2 = this.hypotheses.get('char_2')!;
    if (zd.status === 'accepted' && fi.status === 'refuted') {
      return {
        kind: 'z4',
        label: lang === 'ru' ? 'Распознано: Кольцо с делителями нуля (≅ Z/4Z)' : 'Identified: Ring with zero divisors (≅ Z/4Z)',
        detail:
          lang === 'ru'
            ? 'По подтвержденным аксиомам найдено совпадение с классом Z/4Z (есть делитель нуля, char ≠ 2, |Aut| = 1).'
            : 'Confirmed axioms match the class of Z/4Z (zero divisor exists, char ≠ 2, |Aut| = 1).',
      };
    }
    if (zd.status === 'refuted' && fi.status === 'accepted' && c2.status === 'accepted') {
      return {
        kind: 'f4',
        label: lang === 'ru' ? 'Распознано: Конечное поле (≅ F₄)' : 'Identified: Finite Field (≅ F₄)',
        detail:
          lang === 'ru'
            ? 'По подтвержденным аксиомам найдено совпадение с полем Галуа F₄ (нет делителей нуля, char = 2, все x ≠ c₀ обратимы, |Aut| = 2).'
            : 'Confirmed axioms match Galois field F₄ (no zero divisors, char = 2, every x ≠ c₀ invertible, |Aut| = 2).',
      };
    }
    return {
      kind: 'pending',
      label:
        lang === 'ru'
          ? 'Модель еще не классифицирована (идет отбор аксиом из библиотеки)'
          : 'Structure not yet classified (matching axioms from library)',
      detail:
        lang === 'ru'
          ? 'Агент не знает заранее, что мир — кольцо или поле: он подбирает законы строго по текущей сигнатуре Σ_t.'
          : 'The agent does not assume a ring or field: it tests schemas matching the active signature Σ_t.',
    };
  }

  private oneHot4(idx: number): number[] {
    return [0, 1, 2, 3].map((k) => (k === idx ? 1 : 0));
  }

  private evalTrueOp(op: '+' | '*', aTrue: number, bTrue: number): number {
    if (this.config.worldType === 'Z4') {
      return op === '+' ? (aTrue + bTrue) % 4 : (aTrue * bTrue) % 4;
    }
    // Galois Field F4: {0, 1, α (2), α+1 (3)} with α² = α + 1
    if (op === '+') {
      return aTrue ^ bTrue;
    }
    const f4Mul = [
      [0, 0, 0, 0],
      [0, 1, 2, 3],
      [0, 2, 3, 1],
      [0, 3, 1, 2],
    ];
    return f4Mul[aTrue][bTrue];
  }

  public getTrueLabel(symIdx: number): string {
    const v = this.symToTrue[symIdx];
    if (this.config.worldType === 'Z4') return `${v}`;
    return ['0', '1', 'α', 'α+1'][v];
  }

  /**
   * Executes one concrete binary experiment (a op b) in the hidden 4-element world.
   */
  public probe(op: '+' | '*', aIdx: number, bIdx: number): void {
    this.tickCount++;
    const aTrue = this.symToTrue[aIdx];
    const bTrue = this.symToTrue[bIdx];
    const resTrue = this.evalTrueOp(op, aTrue, bTrue);
    const resIdx = this.trueToSym[resTrue];

    const table = op === '+' ? this.addTable : this.mulTable;
    const isFirstForOp = table.every((row) => row.every((cell) => cell === null));
    table[aIdx][bIdx] = resIdx;

    if (isFirstForOp) {
      if (op === '+') this.hasF1 = true;
      else this.hasF2 = true;
      this.recordSig(op === '+' ? '+F₁ [канал 0]' : '+F₂ [канал 1]');
    }

    // Optional useless noise tag for reduct demonstration
    let noiseBit: 0 | 1 | null = null;
    if (this.config.noiseFeature && !this.noiseDropped) {
      noiseBit = this.rng.next() < 0.5 ? 0 : 1;
      this.noiseTag[aIdx] = noiseBit;
      this.noiseTicks++;
      if (!this.noiseInSig) {
        this.noiseInSig = true;
        this.recomputeAutomorphisms();
        this.recordSig('+Tag(x) [шумовой бит]');
      } else if (this.noiseTicks >= 5) {
        this.noiseInSig = false;
        this.noiseDropped = true;
        this.recomputeAutomorphisms();
        this.recordSig('Reduct(-Tag) [возврат |Aut|]');
      }
    }

    // Emit honest binary receptor-tape frame for this tick
    this.lastFrame = {
      tick: this.tickCount,
      channelBit: op === '+' ? 0 : 1,
      slotA: this.oneHot4(aIdx),
      slotB: this.oneHot4(bIdx),
      slotOut: this.oneHot4(resIdx),
      noiseBit,
      windowOffset: this.getWindowOffset(),
      windowWidth: this.getWindowWidth(),
      visibleIndices: this.getVisibleIndices(),
    };

    this.discoverConstants();
    this.recomputeAutomorphisms();
    this.evaluateHypotheses();

    const chName = op === '+' ? 'F₁' : 'F₂';
    const queryStr = `${chName}(${SYMBOLS[aIdx]}, ${SYMBOLS[bIdx]})`;
    const resStr = SYMBOLS[resIdx];
    this.logs.unshift({
      tick: this.tickCount,
      query: queryStr,
      result: resStr,
      autSize: this.autsFull.length,
      noteRu: `Кадр ленты: ${queryStr} = ${resStr}. Живых автоморфизмов |Aut| = ${this.autsFull.length}.`,
      noteEn: `Tape frame: ${queryStr} = ${resStr}. Live automorphisms |Aut| = ${this.autsFull.length}.`,
    });
    if (this.logs.length > 40) this.logs.pop();
  }

  public stepAgent(): void {
    const plan = this.planNextExperiment();
    const aIdx = SYMBOLS.indexOf(plan.a as (typeof SYMBOLS)[number]);
    const bIdx = SYMBOLS.indexOf(plan.b as (typeof SYMBOLS)[number]);
    this.probe(plan.op, aIdx, bIdx);
  }

  /**
   * Smart MT planner:
   * 1. First sample diagonal & identity candidates for '+' to locate c0.
   * 2. Sample '*' to locate c1 and immediately test zero-divisors x · x = c0!
   * 3. Fill remaining empty cells of both 4x4 Cayley tables to achieve complete knowledge of the 4-element world.
   */
  public planNextExperiment(): FinitePlannedStep {
    // In narrow window_2 mode, only propose probes inside currently visible window indices!
    const vis = this.getVisibleIndices();
    const isWindowLimited = this.getHorizon() === 'window_2';

    if (isWindowLimited) {
      for (const i of vis) {
        for (const j of vis) {
          if (this.addTable[i][j] === null) {
            return {
              op: '+',
              a: SYMBOLS[i],
              b: SYMBOLS[j],
              reasonRu: `Окно рецептора (2/4): исследую пару ${SYMBOLS[i]}, ${SYMBOLS[j]} в канале 0 (F₁). Для остальных сдвиньте окно!`,
              reasonEn: `Narrow tape window (2/4): probing ${SYMBOLS[i]}, ${SYMBOLS[j]} on channel 0 (F₁). Shift window to reach more!`,
            };
          }
        }
      }
      for (const i of vis) {
        for (const j of vis) {
          if (this.mulTable[i][j] === null) {
            return {
              op: '*',
              a: SYMBOLS[i],
              b: SYMBOLS[j],
              reasonRu: `Окно рецептора (2/4): исследую пару ${SYMBOLS[i]}, ${SYMBOLS[j]} в канале 1 (F₂).`,
              reasonEn: `Narrow tape window (2/4): probing ${SYMBOLS[i]}, ${SYMBOLS[j]} on channel 1 (F₂).`,
            };
          }
        }
      }
      return {
        op: '+',
        a: SYMBOLS[vis[0]],
        b: SYMBOLS[vis[0]],
        reasonRu: 'Текущее окно 2/4 изучено целиком! Сдвиньте ленту рецептора (← / →), чтобы увидеть остаток мира.',
        reasonEn: 'Current 2/4 window is exhausted! Slide the receptor tape (← / →) to observe the rest of the world.',
      };
    }

    // Phase 1: probe F₁ to locate neutral element c0
    if (this.c0Idx === null) {
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          if (this.addTable[i][j] === null) {
            return {
              op: '+',
              a: SYMBOLS[i],
              b: SYMBOLS[j],
              reasonRu: `Ищу нейтральный элемент c₀ для канала F₁: проверяю F₁(${SYMBOLS[i]}, ${SYMBOLS[j]}).`,
              reasonEn: `Searching for neutral element c₀ of channel F₁: probing F₁(${SYMBOLS[i]}, ${SYMBOLS[j]}).`,
            };
          }
        }
      }
    }

    // Phase 2: once c0 is known, test diagonal F₁(x, x) = c0?
    const char2 = this.hypotheses.get('char_2')!;
    if (char2.status !== 'accepted' && char2.status !== 'refuted') {
      for (let i = 0; i < 4; i++) {
        if (i !== this.c0Idx && this.addTable[i][i] === null) {
          return {
            op: '+',
            a: SYMBOLS[i],
            b: SYMBOLS[i],
            reasonRu: `Библиотека {F₁, c₀}: проверяю диагональ F₁(${SYMBOLS[i]}, ${SYMBOLS[i]}) = c₀?`,
            reasonEn: `Library {F₁, c₀}: testing diagonal F₁(${SYMBOLS[i]}, ${SYMBOLS[i]}) = c₀?`,
          };
        }
      }
    }

    // Phase 3: probe channel F₂ diagonal F₂(x, x) = c₀?
    const zd = this.hypotheses.get('zero_divisor')!;
    if (zd.status !== 'accepted' && zd.status !== 'refuted') {
      for (let i = 0; i < 4; i++) {
        if (i !== this.c0Idx && this.mulTable[i][i] === null) {
          return {
            op: '*',
            a: SYMBOLS[i],
            b: SYMBOLS[i],
            reasonRu: `Библиотека {F₂, c₀}: проверяю нильпотентность / делитель нуля F₂(${SYMBOLS[i]}, ${SYMBOLS[i]}) = c₀?`,
            reasonEn: `Library {F₂, c₀}: testing nilpotent / zero divisor F₂(${SYMBOLS[i]}, ${SYMBOLS[i]}) = c₀?`,
          };
        }
      }
    }

    // Phase 4: find neutral element c1 for channel F₂
    if (this.c1Idx === null) {
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          if (this.mulTable[i][j] === null) {
            return {
              op: '*',
              a: SYMBOLS[i],
              b: SYMBOLS[j],
              reasonRu: `Ищу нейтральный элемент c₁ для канала F₂: проверяю F₂(${SYMBOLS[i]}, ${SYMBOLS[j]}).`,
              reasonEn: `Searching for neutral element c₁ of channel F₂: probing F₂(${SYMBOLS[i]}, ${SYMBOLS[j]}).`,
            };
          }
        }
      }
    }

    // Phase 5: fill remaining cells in F₁ then F₂ for complete decidable knowledge
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        if (this.addTable[i][j] === null) {
          return {
            op: '+',
            a: SYMBOLS[i],
            b: SYMBOLS[j],
            reasonRu: `Достраиваю полную таблицу канала F₁: F₁(${SYMBOLS[i]}, ${SYMBOLS[j]}).`,
            reasonEn: `Completing finite Cayley table of F₁: F₁(${SYMBOLS[i]}, ${SYMBOLS[j]}).`,
          };
        }
      }
    }

    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        if (this.mulTable[i][j] === null) {
          return {
            op: '*',
            a: SYMBOLS[i],
            b: SYMBOLS[j],
            reasonRu: `Достраиваю полную таблицу канала F₂: F₂(${SYMBOLS[i]}, ${SYMBOLS[j]}).`,
            reasonEn: `Completing finite Cayley table of F₂: F₂(${SYMBOLS[i]}, ${SYMBOLS[j]}).`,
          };
        }
      }
    }

    return {
      op: '*',
      a: SYMBOLS[0],
      b: SYMBOLS[0],
      reasonRu: 'Обе таблицы 4×4 познаны полностью! Лента рецептора покрыла всю конечную вселенную.',
      reasonEn: 'Both 4×4 tables are 100% known! The receptor tape covered the entire finite universe.',
    };
  }

  private discoverConstants(): void {
    // c0: element j such that a + j = a for at least 2 distinct a (and never fails)
    if (this.c0Idx === null) {
      for (let cand = 0; cand < 4; cand++) {
        let hits = 0;
        let fails = 0;
        for (let a = 0; a < 4; a++) {
          if (this.addTable[a][cand] !== null) {
            if (this.addTable[a][cand] === a) hits++;
            else fails++;
          }
          if (this.addTable[cand][a] !== null) {
            if (this.addTable[cand][a] === a) hits++;
            else fails++;
          }
        }
        if (hits >= 2 && fails === 0) {
          this.c0Idx = cand;
          this.recomputeAutomorphisms();
          this.recordSig(`+c₀=${SYMBOLS[cand]} [dcl(∅)]`);
          break;
        }
      }
    }

    // c1: element j != c0 such that a * j = a for at least 2 distinct a != c0 (and never fails)
    if (this.c1Idx === null && this.c0Idx !== null) {
      for (let cand = 0; cand < 4; cand++) {
        if (cand === this.c0Idx) continue;
        let hits = 0;
        let fails = 0;
        for (let a = 0; a < 4; a++) {
          if (a === this.c0Idx) continue;
          if (this.mulTable[a][cand] !== null) {
            if (this.mulTable[a][cand] === a) hits++;
            else fails++;
          }
          if (this.mulTable[cand][a] !== null) {
            if (this.mulTable[cand][a] === a) hits++;
            else fails++;
          }
        }
        if (hits >= 2 && fails === 0) {
          this.c1Idx = cand;
          this.recomputeAutomorphisms();
          this.recordSig(`+c₁=${SYMBOLS[cand]} [dcl(∅)]`);
          break;
        }
      }
    }
  }

  /**
   * Exact S4 enumeration of all 24 permutations to compute real Aut(M_t), orbits, and dcl(∅).
   */
  private recomputeAutomorphisms(): void {
    const checkTable = (perm: number[], table: (number | null)[][]): boolean => {
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          const val = table[i][j];
          if (val !== null) {
            const imgVal = table[perm[i]][perm[j]];
            if (imgVal !== null && imgVal !== perm[val]) return false;
            // Also require domain closure of partial structure if strict:
            // if (i,j) is known and (p(i), p(j)) is known, they must match.
          }
        }
      }
      return true;
    };

    this.autsAddOnly = S4_PERMS.filter((p) => {
      if (this.c0Idx !== null && p[this.c0Idx] !== this.c0Idx) return false;
      return checkTable(p, this.addTable);
    });

    this.autsFull = S4_PERMS.filter((p) => {
      if (this.c0Idx !== null && p[this.c0Idx] !== this.c0Idx) return false;
      if (this.c1Idx !== null && p[this.c1Idx] !== this.c1Idx) return false;
      if (this.noiseInSig) {
        for (let i = 0; i < 4; i++) {
          if (this.noiseTag[i] !== null && this.noiseTag[p[i]] !== null && this.noiseTag[i] !== this.noiseTag[p[i]]) {
            return false;
          }
        }
      }
      return checkTable(p, this.addTable) && checkTable(p, this.mulTable);
    });

    // Compute exact orbits under autsFull
    const visited = [false, false, false, false];
    const orbits: string[][] = [];
    for (let i = 0; i < 4; i++) {
      if (visited[i]) continue;
      const orbSet = new Set<number>([i]);
      for (const p of this.autsFull) orbSet.add(p[i]);
      const members = Array.from(orbSet).sort().map((idx) => {
        visited[idx] = true;
        return SYMBOLS[idx];
      });
      orbits.push(members);
    }
    this.orbits = orbits;
    this.dclElements = orbits.filter((o) => o.length === 1).map((o) => o[0]);
  }

  private evaluateHypotheses(): void {
    const activeSig = new Set(this.getActiveSignatureSymbols());
    // Unlock any library schema whose required signature symbols are now available
    for (const h of this.hypotheses.values()) {
      const matched = h.requiredSig.every((sym) => activeSig.has(sym));
      if (matched && h.status === 'locked') {
        h.status = 'candidate';
      }
    }

    // 0a. Idempotence of F₁: ∀x F₁(x, x) = x
    const idem = this.hypotheses.get('idempotent_f1')!;
    if (idem.status !== 'locked') {
      let counter: string | undefined;
      let checked = 0;
      for (let i = 0; i < 4; i++) {
        const d = this.addTable[i][i];
        if (d !== null) {
          checked++;
          if (d !== i) counter = `F₁(${SYMBOLS[i]},${SYMBOLS[i]}) = ${SYMBOLS[d]} ≠ ${SYMBOLS[i]}`;
        }
      }
      if (counter) {
        idem.status = 'refuted';
        idem.witness = counter;
      } else if (checked === 4) {
        idem.status = 'accepted';
      } else if (checked > 0) {
        idem.status = 'testing';
      }
    }

    // 0b. Associativity of F₁: ∀x,y,z F₁(F₁(x,y), z) = F₁(x, F₁(y,z))
    const assoc = this.hypotheses.get('assoc_f1')!;
    if (assoc.status !== 'locked') {
      let checked = 0;
      let bad: string | undefined;
      for (let x = 0; x < 4; x++) {
        for (let y = 0; y < 4; y++) {
          const xy = this.addTable[x][y];
          if (xy === null) continue;
          for (let z = 0; z < 4; z++) {
            const yz = this.addTable[y][z];
            if (yz === null) continue;
            const lhs = this.addTable[xy][z];
            const rhs = this.addTable[x][yz];
            if (lhs !== null && rhs !== null) {
              checked++;
              if (lhs !== rhs) bad = `(${SYMBOLS[x]},${SYMBOLS[y]},${SYMBOLS[z]})`;
            }
          }
        }
      }
      if (bad) {
        assoc.status = 'refuted';
        assoc.witness = bad;
      } else if (checked >= 16) {
        assoc.status = 'accepted';
        assoc.witness = `${checked}/64`;
      } else if (checked >= 1) {
        assoc.status = 'testing';
        assoc.witness = `${checked}/64`;
      }
    }

    // 0c. Distributivity F₂(x, F₁(y,z)) = F₁(F₂(x,y), F₂(x,z))
    const dist = this.hypotheses.get('dist_f2_f1')!;
    if (dist.status !== 'locked') {
      let checked = 0;
      let bad: string | undefined;
      for (let x = 0; x < 4; x++) {
        for (let y = 0; y < 4; y++) {
          const xy = this.mulTable[x][y];
          if (xy === null) continue;
          for (let z = 0; z < 4; z++) {
            const yz = this.addTable[y][z];
            const xz = this.mulTable[x][z];
            if (yz === null || xz === null) continue;
            const lhs = this.mulTable[x][yz];
            const rhs = this.addTable[xy][xz];
            if (lhs !== null && rhs !== null) {
              checked++;
              if (lhs !== rhs) bad = `(${SYMBOLS[x]},${SYMBOLS[y]},${SYMBOLS[z]})`;
            }
          }
        }
      }
      if (bad) {
        dist.status = 'refuted';
        dist.witness = bad;
      } else if (checked >= 16) {
        dist.status = 'accepted';
        dist.witness = `${checked}/64`;
      } else if (checked >= 1) {
        dist.status = 'testing';
        dist.witness = `${checked}/64`;
      }
    }

    // 1. Zero divisor: ∃x (x != c0 && x * x == c0)
    const zd = this.hypotheses.get('zero_divisor')!;
    if (zd.status !== 'locked' && this.c0Idx !== null) {
      let witness: string | undefined;
      let checkedNonZero = 0;
      for (let i = 0; i < 4; i++) {
        if (i === this.c0Idx) continue;
        const sq: number | null = this.mulTable[i][i];
        if (sq !== null) {
          checkedNonZero++;
          if (sq === this.c0Idx) {
            witness = `F₂(${SYMBOLS[i]}, ${SYMBOLS[i]}) = ${SYMBOLS[this.c0Idx]}`;
          }
        }
      }
      if (witness) {
        zd.status = 'accepted';
        zd.witness = witness;
      } else if (checkedNonZero === 3) {
        zd.status = 'refuted';
        zd.witness = '∀x≠c₀ (F₂(x,x) ≠ c₀)';
      } else if (checkedNonZero > 0) {
        zd.status = 'testing';
      }
    }

    // 2. Characteristic 2: ∀x (x + x == c0)
    const c2 = this.hypotheses.get('char_2')!;
    if (c2.status !== 'locked' && this.c0Idx !== null) {
      let counter: string | undefined;
      let checked = 0;
      for (let i = 0; i < 4; i++) {
        const dbl = this.addTable[i][i];
        if (dbl !== null) {
          checked++;
          if (dbl !== this.c0Idx) {
            counter = `F₁(${SYMBOLS[i]}, ${SYMBOLS[i]}) = ${SYMBOLS[dbl]} ≠ ${SYMBOLS[this.c0Idx]}`;
          }
        }
      }
      if (counter) {
        c2.status = 'refuted';
        c2.witness = counter;
      } else if (checked === 4) {
        c2.status = 'accepted';
        c2.witness = '∀x F₁(x, x) = c₀';
      } else if (checked > 0) {
        c2.status = 'testing';
      }
    }

    // 3. Field inverse: ∀x != c0 ∃y (x * y == c1)
    const fi = this.hypotheses.get('field_inverse')!;
    if (fi.status !== 'locked' && this.c0Idx !== null && this.c1Idx !== null) {
      let allInvertible = true;
      let missingSome = false;
      let nonInvertibleSym: string | undefined;
      for (let i = 0; i < 4; i++) {
        if (i === this.c0Idx) continue;
        const row = this.mulTable[i];
        const hasOne = row.some((v) => v === this.c1Idx);
        const rowComplete = row.every((v) => v !== null);
        if (!hasOne) {
          allInvertible = false;
          if (rowComplete) {
            nonInvertibleSym = SYMBOLS[i];
          } else {
            missingSome = true;
          }
        }
      }
      if (nonInvertibleSym) {
        fi.status = 'refuted';
        fi.witness = `¬∃y F₂(${nonInvertibleSym}, y) = c₁`;
      } else if (allInvertible) {
        fi.status = 'accepted';
        fi.witness = '∀x≠c₀ ∃y F₂(x,y) = c₁';
      } else if (!missingSome) {
        fi.status = 'testing';
      }
    }

    // 4. Commutativity of F₁ and F₂
    const checkComm = (id: 'comm_add' | 'comm_mul', table: (number | null)[][]) => {
      const h = this.hypotheses.get(id)!;
      if (h.status === 'locked') return;
      let pairs = 0;
      let bad: string | undefined;
      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          if (table[i][j] !== null && table[j][i] !== null) {
            pairs++;
            if (table[i][j] !== table[j][i]) {
              bad = `${SYMBOLS[i]},${SYMBOLS[j]}`;
            }
          }
        }
      }
      if (bad) {
        h.status = 'refuted';
        h.witness = bad;
      } else if (pairs >= 4) {
        h.status = 'accepted';
      } else if (pairs >= 1) {
        h.status = 'testing';
      }
    };
    checkComm('comm_add', this.addTable);
    checkComm('comm_mul', this.mulTable);
  }

  private recordSig(event: string): void {
    this.sigHistory.push({
      step: this.sigHistory.length,
      tick: this.tickCount,
      event,
      autSize: this.autsFull.length,
      dclSize: this.dclElements.length,
    });
  }

  public isComplete(): boolean {
    return (
      this.addTable.every((r) => r.every((c) => c !== null)) &&
      this.mulTable.every((r) => r.every((c) => c !== null))
    );
  }

  public getConfig(): FiniteConfig {
    return { ...this.config };
  }

  public getTick(): number {
    return this.tickCount;
  }

  public getAddTable(): (number | null)[][] {
    return this.addTable;
  }

  public getMulTable(): (number | null)[][] {
    return this.mulTable;
  }

  public getC0(): string | null {
    return this.c0Idx !== null ? SYMBOLS[this.c0Idx] : null;
  }

  public getC1(): string | null {
    return this.c1Idx !== null ? SYMBOLS[this.c1Idx] : null;
  }

  public getAutomorphismsFormatted(): string[] {
    return this.autsFull.map(formatPermutation);
  }

  public getAutSizeFull(): number {
    return this.autsFull.length;
  }

  public getAutSizeAddOnly(): number {
    return this.autsAddOnly.length;
  }

  public getOrbits(): string[][] {
    return this.orbits;
  }

  public getDcl(): string[] {
    return this.dclElements;
  }

  public getHypotheses(): FiniteHypothesis[] {
    return Array.from(this.hypotheses.values());
  }

  public getSigHistory(): FiniteSigStage[] {
    return this.sigHistory;
  }

  public getLogs(): FiniteTickLog[] {
    return this.logs;
  }

  public isNoiseDropped(): boolean {
    return this.noiseDropped;
  }

  public generateLean4(): string {
    const zd = this.hypotheses.get('zero_divisor')!;
    const fi = this.hypotheses.get('field_inverse')!;
    const lines = [
      `-- Auto-generated Finite Model-Theoretic Theory (4-element carrier)`,
      `-- Discovered |Aut(M)| = ${this.autsFull.length}, |dcl(∅)| = ${this.dclElements.length}`,
      `namespace FiniteModelTheoreticAgent`,
      ``,
      `structure FiniteRing4 (α : Type) where`,
      `  add : α → α → α`,
      `  mul : α → α → α`,
      `  c0 : α`,
      `  c1 : α`,
      ``,
      `section DiscoveredAxioms`,
      `  variable {α : Type} (R : FiniteRing4 α)`,
      `  axiom c0_ne_c1 : R.c0 ≠ R.c1`,
    ];
    if (zd.status === 'accepted') {
      lines.push(`  -- Separated as Z/4Z via zero divisor: ${zd.witness}`);
      lines.push(`  axiom has_zero_divisor : ∃ x : α, x ≠ R.c0 ∧ R.mul x x = R.c0`);
    } else if (zd.status === 'refuted') {
      lines.push(`  -- Separated as Galois Field F₄: no nonzero zero divisors`);
      lines.push(`  axiom no_zero_divisor : ∀ x : α, x ≠ R.c0 → R.mul x x ≠ R.c0`);
    }
    if (fi.status === 'accepted') {
      lines.push(`  axiom field_inv : ∀ x : α, x ≠ R.c0 → ∃ y : α, R.mul x y = R.c1`);
    }
    lines.push(`end DiscoveredAxioms`);
    lines.push(`end FiniteModelTheoreticAgent`);
    return lines.join('\n');
  }
}

export { SYMBOLS as FINITE_SYMBOLS };
