import { SeededRNG } from '../world';
import { AXIOM_LIBRARY } from './axiomLibrary';
import { UniversalCartridge } from './cartridges';
import {
  applyDeductiveClosure,
  checkBinaryPreGate,
  checkTwoBinaryPreGate,
  checkUnaryPreGate,
  generateCompilableLean4,
} from './deductiveEngine';
import {
  discoverMixedRingSplitting,
  synthesizeBinaryFallbackLaws,
  synthesizeTernaryEquationalLaws,
} from './mode2Discovery';
import { PCA10BitCodec } from './pcaCodec';
import { RCFPointPair, synthesizeRCF } from './rcfSynthesizer';
import { synthesizeDiscreteFunctionLaw } from './termSynthesizer';
import { matchKnownTheory } from './theoryRegistry';
import {
  AxiomSchema,
  AxiomStatus,
  CommandDocEntry,
  DiagramEdge,
  DiagramNode,
  NarrativeEntry,
  PipelinePacket,
  PrimaryBitPair,
  SensorLogEntry,
  SignatureStep,
  TheoryAxiomState,
  TheoryPhase,
  UniversalSnapshot,
} from './types';

export const FACTS_REQUIRED_FOR_PACKING = 6;
export const CONFIRM_TRIALS_TARGET = 10;

const DIVISIBLE_SCHEMA: AxiomSchema = {
  id: 't_div_c1',
  kind: 'two_binary_ops',
  formula: '∃y  (y ⊕ y = c₁)',
  latex: '\\exists y\\;(y \\oplus y = c_1)',
  descRu: 'Делимость единицы пополам (разделяет дискретный мир Z и делимый Q).',
  descEn: 'Halving the unit c₁ (separates discrete Z from divisible Q).',
};

interface RawFrame {
  actionId: number;
  motorBits: string;
  bits: number[];
}

interface InferredLayout {
  c: number; // leading channel / command prefix bits
  k: 2 | 3 | 4; // number of equal-width object slots
  L: number; // bit width of each slot
  e: number; // trailing extra bit (noise candidate)
  score: number;
}

type InferredMode =
  | 'unary_only'
  | 'unary_and_binary'
  | 'binary_only'
  | 'two_binary'
  | 'mixed_ternary_rel'
  | 'ternary_op'
  | 'temporal_action';

/**
 * Blind sub-pixel optical centroid decoder reading ONLY the G×G CCD pixel array.
 * Returns normalized focal-plane centroid (x, y) in [-1, 1]^2 and peak pixel index.
 */
function decodeCCDCentroid(
  raw: ArrayLike<number>,
  G: number
): { x: number; y: number; peakRow: number; peakCol: number } {
  const pxSize = 2 / G;
  let tot = 0;
  let sx = 0;
  let sy = 0;
  let bestVal = -1;
  let peakRow = 0;
  let peakCol = 0;
  for (let row = 0; row < G; row++) {
    const py = -1 + (row + 0.5) * pxSize;
    for (let col = 0; col < G; col++) {
      const val = raw[row * G + col] ?? 0;
      if (val > bestVal) {
        bestVal = val;
        peakRow = row;
        peakCol = col;
      }
      if (val <= 0) continue;
      const px = -1 + (col + 0.5) * pxSize;
      tot += val;
      sx += val * px;
      sy += val * py;
    }
  }
  if (tot <= 1e-12) return { x: 0, y: 0, peakRow, peakCol };
  return { x: sx / tot, y: sy / tot, peakRow, peakCol };
}

/**
 * Unified single-theory Model-Theoretic Agent with blind signature discovery
 * and signature-lattice navigation (NO WireLayout hints from worlds!).
 */
export class UniversalAgent {
  private cartridge: UniversalCartridge;
  private codec: PCA10BitCodec;
  private tick = 0;
  private motorRng = new SeededRNG(4242);

  // Raw binary observation history (for blind noise reduct & layout inference)
  private rawFrames: RawFrame[] = [];
  private droppedNoiseBits: Set<number> = new Set();
  private activeLayout: InferredLayout | null = null;
  private inferredMode: InferredMode = 'unary_only';
  private activeSlotWidth = -1;

  // Symbol interning for the current inferred slot width
  private slotBitsToSym: Map<string, string> = new Map();
  private symCounter = 0;
  private domainAll: Set<string> = new Set();

  // Rebuilt relational tables from inferred layout
  private unaryMap: Map<string, string> = new Map();
  private bin0: Map<string, string> = new Map();
  private bin1: Map<string, string> = new Map();
  private ternaryMap: Map<string, string> = new Map();
  private mixedRelTriples: [string, string, string][] = [];
  private mixedRelCollisions = 0;
  private discoveryMode: 'mode1_bank' | 'mode2_invention' = 'mode1_bank';
  private temporalMap: Map<string, string> = new Map();
  private temporalConflicts = 0;
  private temporalRepeats = 0;
  private activeSlotKey = '';
  private passiveInitialBits: string | null = null;
  private passivePrevCentroid: [number, number] | null = null;
  private passiveLastFrame: number[] = [];
  private passiveLastCentroid: [number, number] = [0, 0];
  private passivePeakSymbols: string[] = [];

  private c0Sym: string | null = null;
  private c1Sym: string | null = null;
  private opticalPairs: RCFPointPair[] = [];
  private discoveredFocus: { x: number; y: number } | undefined;
  private opticsDepth = 1;
  private packingAnnounced = false;
  private confirmedIds: Set<string> = new Set();
  private refutedIds: Set<string> = new Set();

  private signatureHistory: SignatureStep[] = [];
  private lastPacket: PipelinePacket | null = null;
  private sensorLog: SensorLogEntry[] = [];
  private primaryPairs: PrimaryBitPair[] = [];
  private diagramAtoms: string[] = [];
  private narrative: NarrativeEntry[] = [];
  private recentNodes: Set<string> = new Set();
  private recentEdgeKey = '';
  private cmdStats: Map<number, { uses: number; changed: number; fixed: number; lastFact: string }> = new Map();
  private lastCmdId: number | null = null;

  constructor(cartridge: UniversalCartridge) {
    this.cartridge = cartridge;
    this.codec = new PCA10BitCodec(cartridge.rawDim);
    this.syncPassiveInitialFrame();
    this.initSignatureHistory();
  }

  private syncPassiveInitialFrame(): void {
    this.passivePeakSymbols = [];
    if (this.cartridge.isPassive && this.cartridge.readInitialFrame) {
      const initRaw = this.cartridge.readInitialFrame();
      const G = Math.max(1, Math.round(Math.sqrt(initRaw.length)));
      const c0 = decodeCCDCentroid(initRaw, G);
      this.passiveInitialBits = `px_${c0.peakRow}_${c0.peakCol}`;
      this.passivePrevCentroid = [c0.x, c0.y];
      this.passiveLastFrame = Array.from(initRaw);
      this.passiveLastCentroid = [c0.x, c0.y];
    } else {
      this.passiveInitialBits = null;
      this.passivePrevCentroid = null;
      this.passiveLastFrame = [];
      this.passiveLastCentroid = [0, 0];
    }
  }

  private initSignatureHistory(): void {
    this.signatureHistory = [
      {
        tick: 0,
        signature: ['=', 'P₀'],
        kind: 'init',
        reasonRu: 'Первичный битовый предикат «отправил / получил»',
        reasonEn: 'Primary sent/received bit relation',
      },
    ];
  }

  public getCartridge(): UniversalCartridge {
    return this.cartridge;
  }

  public reset(): void {
    this.cartridge.reset();
    this.codec = new PCA10BitCodec(this.cartridge.rawDim);
    this.tick = 0;
    this.motorRng = new SeededRNG(4242);
    this.rawFrames = [];
    this.droppedNoiseBits.clear();
    this.activeLayout = null;
    this.inferredMode = 'unary_only';
    this.activeSlotWidth = -1;
    this.slotBitsToSym.clear();
    this.symCounter = 0;
    this.domainAll.clear();
    this.unaryMap.clear();
    this.bin0.clear();
    this.bin1.clear();
    this.ternaryMap.clear();
    this.mixedRelTriples = [];
    this.mixedRelCollisions = 0;
    this.discoveryMode = 'mode1_bank';
    this.temporalMap.clear();
    this.temporalConflicts = 0;
    this.temporalRepeats = 0;
    this.activeSlotKey = '';
    this.syncPassiveInitialFrame();
    this.c0Sym = null;
    this.c1Sym = null;
    this.opticalPairs = [];
    this.discoveredFocus = undefined;
    this.opticsDepth = 1;
    this.packingAnnounced = false;
    this.confirmedIds.clear();
    this.refutedIds.clear();
    this.initSignatureHistory();
    this.lastPacket = null;
    this.sensorLog = [];
    this.primaryPairs = [];
    this.diagramAtoms = [];
    this.narrative = [];
    this.recentNodes.clear();
    this.recentEdgeKey = '';
    this.cmdStats.clear();
    this.lastCmdId = null;
  }

  private symFor(slotBits: string): string {
    let sym = this.slotBitsToSym.get(slotBits);
    if (!sym) {
      sym = `s${++this.symCounter}`;
      this.slotBitsToSym.set(slotBits, sym);
    }
    this.domainAll.add(sym);
    return sym;
  }

  private getFactCount(): number {
    return (
      this.unaryMap.size +
      this.bin0.size +
      this.bin1.size +
      this.ternaryMap.size +
      this.mixedRelTriples.length +
      this.temporalMap.size
    );
  }

  private selectNextAction(): number {
    const K = this.cartridge.actionCount;
    if (K === 2) {
      const u0 = this.cmdStats.get(0)?.uses ?? 0;
      const u1 = this.cmdStats.get(1)?.uses ?? 0;
      // First explore operator 0 alone to form minimal signature Σ₁
      if (u0 < 8 && u1 === 0) return 0;
      // Then expand to operator 1 to catch up (triggers Σ₁ → Σ₂ expansion!)
      if (u1 < u0) return 1;
      return this.tick % 2 === 0 ? 1 : 0;
    }
    if (K <= 8) {
      // Probe boundary/state repeats early to test determinism & detect noise bits, then explore
      const warmup = [0, 0, 0, 0, 3, 3, 3, 3, 1, 2, 4, 5];
      if (this.tick < warmup.length) return warmup[this.tick] % K;
      return this.motorRng.nextInt(0, K - 1);
    }
    return this.tick % K;
  }

  private describeMotorReason(actionId: number, chosenId: number): { ru: string; en: string } {
    if (this.cartridge.isPassive) {
      return {
        ru: 'Пассивный телескоп: движений нет, буферизация кадров ПЗС 10×10',
        en: 'Passive telescope: motionless, buffering 10×10 CCD frames',
      };
    }
    if (actionId >= 0) {
      return {
        ru: `Ручной импульс оператора (${this.cartridge.getActionLabel(actionId, 'ru')})`,
        en: `Manual operator impulse (${this.cartridge.getActionLabel(actionId, 'en')})`,
      };
    }
    const facts = this.getFactCount();
    const u0 = this.cmdStats.get(0)?.uses ?? 0;
    const u1 = this.cmdStats.get(1)?.uses ?? 0;
    if (this.cartridge.actionCount === 2 && chosenId === 1 && u0 >= 8 && u1 === 0) {
      return {
        ru: 'Экспансия сигнатуры: подключаю второй оператор CMD_1 для расширения Σ₁ → Σ₂',
        en: 'Signature expansion: probing second operator CMD_1 to expand Σ₁ → Σ₂',
      };
    }
    if (facts < FACTS_REQUIRED_FOR_PACKING) {
      return {
        ru: `Моторный лепет: собираю первичные факты (${facts}/${FACTS_REQUIRED_FOR_PACKING} до упаковки)`,
        en: `Motor babbling: gathering primary facts (${facts}/${FACTS_REQUIRED_FOR_PACKING} before packing)`,
      };
    }
    return {
      ru: 'Активный эксперимент: проверяю устойчивость формул открытой теории',
      en: 'Active experiment: stress-testing candidate axioms of the discovered theory',
    };
  }

  /**
   * Blind noise-bit detector (Reduct):
   * A bit j is provably non-deterministic noise if at least 2 distinct (motorBits, rest_of_frame)
   * contexts observe BOTH 0 and 1 at position j, AND the multi-bit variation is NOT a genuine
   * multi-valued relation (where many pairs sharing motorBits differ in ≥ 2 bits simultaneously).
   */
  private detectNoiseBits(): number[] {
    const newlyDropped: number[] = [];
    if (this.rawFrames.length < 8) return newlyDropped;
    const D = this.cartridge.rawDim;

    // Guard against misclassifying a multi-valued relation R(x,y,z) as independent single-bit noise
    const byMotor = new Map<string, number[][]>();
    let multiBitDiffPairs = 0;
    for (const f of this.rawFrames) {
      let arr = byMotor.get(f.motorBits);
      if (!arr) {
        arr = [];
        byMotor.set(f.motorBits, arr);
      }
      for (const prev of arr) {
        let diff = 0;
        for (let i = 0; i < D; i++) {
          if (this.droppedNoiseBits.has(i)) continue;
          if (prev[i] !== f.bits[i]) diff++;
          if (diff >= 2) break;
        }
        if (diff >= 2) multiBitDiffPairs++;
      }
      arr.push(f.bits);
    }
    if (multiBitDiffPairs >= 3) return newlyDropped;

    for (let j = 0; j < D; j++) {
      if (this.droppedNoiseBits.has(j)) continue;
      const seenByCtx = new Map<string, number>(); // bitmask: 1=saw0, 2=saw1, 3=both
      let flipContexts = 0;
      for (const f of this.rawFrames) {
        let rest = f.motorBits + '|';
        for (let i = 0; i < D; i++) {
          if (i === j || this.droppedNoiseBits.has(i)) rest += '_';
          else rest += f.bits[i];
        }
        const mask = f.bits[j] === 1 ? 2 : 1;
        const prev = seenByCtx.get(rest) ?? 0;
        const next = prev | mask;
        if (prev !== 3 && next === 3) {
          flipContexts++;
          if (flipContexts >= 2) break;
        }
        seenByCtx.set(rest, next);
      }
      if (flipContexts >= 2) {
        this.droppedNoiseBits.add(j);
        newlyDropped.push(j);
      }
    }
    return newlyDropped;
  }

  /**
   * Blind frame-structure inference (NO hints from world cartridges).
   * Scores candidate decompositions (c prefix bits, k equal slots of width L, e trailing bits)
   * by motor-echo alignment, sort overlap, Hamming-weight consistency, determinism, and Occam penalty.
   */
  private inferLayout(): InferredLayout {
    const D = this.cartridge.rawDim;
    const activeCols: number[] = [];
    for (let i = 0; i < D; i++) {
      if (!this.droppedNoiseBits.has(i)) activeCols.push(i);
    }
    const Dp = activeCols.length;
    const nFrames = this.rawFrames.length;

    let best: InferredLayout = { c: 0, k: 2, L: Math.max(1, Math.floor(Dp / 2)), e: Dp % 2, score: -999 };

    for (const c of [0, 1, 2, 3]) {
      for (const k of [2, 3, 4] as const) {
        for (const e of [0, 1]) {
          const rem = Dp - c - e;
          if (rem <= 0 || rem % k !== 0) continue;
          const L = rem / k;
          if (L < 3) continue;

          const sInSet = new Set<string>();
          const sOutSet = new Set<string>();
          const wSum = new Array<number>(k).fill(0);
          const detMap = new Map<string, string>();
          let conflicts = 0;
          let prefixMatches = 0;
          let exactMotorEchoMatches = 0;

          for (const f of this.rawFrames) {
            let prefix = '';
            for (let i = 0; i < c; i++) prefix += f.bits[activeCols[i]];
            if (c > 0 && f.motorBits.startsWith(prefix)) prefixMatches++;

            const slots: string[] = [];
            for (let m = 0; m < k; m++) {
              let sb = '';
              let ones = 0;
              const base = c + m * L;
              for (let p = 0; p < L; p++) {
                const bit = f.bits[activeCols[base + p]];
                sb += bit;
                ones += bit;
              }
              slots.push(sb);
              wSum[m] += ones;
            }

            const motorExpect = prefix + slots.slice(0, k - 1).join('');
            const isUnaryDiagEcho =
              k === 3 &&
              slots[0] === slots[1] &&
              f.motorBits.length === prefix.length + L &&
              f.motorBits === prefix + slots[0];
            if (
              (f.motorBits.length === motorExpect.length && f.motorBits === motorExpect) ||
              isUnaryDiagEcho
            ) {
              exactMotorEchoMatches++;
            }

            for (let m = 0; m < k - 1; m++) sInSet.add(slots[m]);
            const outSlot = slots[k - 1];
            sOutSet.add(outSlot);

            const key = `${prefix}|${slots.slice(0, k - 1).join('|')}`;
            const known = detMap.get(key);
            if (known !== undefined && known !== outSlot) conflicts++;
            else detMap.set(key, outSlot);
          }

          let interCount = 0;
          for (const x of sInSet) {
            if (sOutSet.has(x)) interCount++;
          }
          const overlapScore = interCount / Math.max(1, Math.min(sInSet.size, sOutSet.size));

          const wAvgs = wSum.map((s) => s / Math.max(1, nFrames));
          let maxDiff = 0;
          for (let m = 1; m < k; m++) maxDiff = Math.max(maxDiff, Math.abs(wAvgs[m] - wAvgs[0]));
          const weightPenalty = maxDiff / L;

          let detScore = 1 - conflicts / Math.max(1, nFrames);
          if (conflicts > 0) detScore -= 0.6;

          const prefixBonus =
            c === 0 ? 0 : prefixMatches === nFrames ? 0.25 : -0.25;
          const motorEchoBonus =
            exactMotorEchoMatches === nFrames ? 0.9 : 0;

          const score =
            detScore +
            0.7 * overlapScore -
            0.5 * weightPenalty +
            prefixBonus +
            motorEchoBonus -
            0.18 * e -
            0.01 * c -
            0.02 * (k - 2);

          if (score > best.score) {
            best = { c, k, L, e, score };
          }
        }
      }
    }

    return best;
  }

  private hasDelta(): boolean {
    return this.temporalConflicts === 0 && this.temporalRepeats >= 4;
  }

  private extractSlots(bits: number[], activeCols: number[], layout: InferredLayout): {
    prefix: string;
    slots: string[];
    trailing: string;
  } {
    let prefix = '';
    for (let i = 0; i < layout.c; i++) prefix += bits[activeCols[i]];
    const slots: string[] = [];
    for (let m = 0; m < layout.k; m++) {
      let sb = '';
      const base = layout.c + m * layout.L;
      for (let p = 0; p < layout.L; p++) {
        sb += bits[activeCols[base + p]];
      }
      slots.push(sb);
    }
    let trailing = '';
    const tStart = layout.c + layout.k * layout.L;
    for (let i = tStart; i < activeCols.length; i++) {
      trailing += bits[activeCols[i]];
    }
    return { prefix, slots, trailing };
  }

  /**
   * Rebuilds symbolic tables and inferred signature mode purely from raw frames + active layout.
   */
  private rebuildFromLayout(layout: InferredLayout): {
    lastFact: string;
    lastPrimaryAtom: string;
    lastSymA: string;
    lastSymOut: string;
    lastCmdKey: number;
    lastChanged: boolean;
    lastFixed: boolean;
  } {
    const D = this.cartridge.rawDim;
    const activeCols: number[] = [];
    for (let i = 0; i < D; i++) {
      if (!this.droppedNoiseBits.has(i)) activeCols.push(i);
    }

    const slotKey = `${layout.L}:${layout.e}`;
    if (layout.L !== this.activeSlotWidth || slotKey !== this.activeSlotKey) {
      this.slotBitsToSym.clear();
      this.symCounter = 0;
      this.activeSlotWidth = layout.L;
      this.activeSlotKey = slotKey;
    }

    this.domainAll.clear();
    this.unaryMap.clear();
    this.bin0.clear();
    this.bin1.clear();
    this.ternaryMap.clear();
    this.mixedRelTriples = [];
    this.mixedRelCollisions = 0;
    this.discoveryMode = 'mode1_bank';
    this.temporalMap.clear();
    this.temporalConflicts = 0;
    this.temporalRepeats = 0;
    this.diagramAtoms = [];

    // Pre-scan channels for k === 3 to infer arity (unary diagonal, genuine binary, or non-functional mixed relation)
    const chSeen = new Set<number>();
    const chNonDiag = new Set<number>();
    const ch0ByPair = new Map<string, Set<string>>();
    if (layout.k === 3) {
      for (const f of this.rawFrames) {
        const { prefix, slots } = this.extractSlots(f.bits, activeCols, layout);
        const ch = prefix.length > 0 ? parseInt(prefix, 2) : 0;
        chSeen.add(ch);
        if (slots[0] !== slots[1]) chNonDiag.add(ch);
        if (ch === 0) {
          const pk = `${slots[0]},${slots[1]}`;
          let outs = ch0ByPair.get(pk);
          if (!outs) {
            outs = new Set();
            ch0ByPair.set(pk, outs);
          }
          outs.add(slots[2]);
        }
      }
    }
    let ch0Collisions = 0;
    for (const outs of ch0ByPair.values()) {
      if (outs.size > 1) ch0Collisions++;
    }
    this.mixedRelCollisions = ch0Collisions;

    let mode: InferredMode = 'unary_only';
    if (layout.k === 4) {
      mode = 'ternary_op';
      this.discoveryMode = 'mode2_invention';
    } else if (layout.k === 2 && layout.c === 0) {
      mode = 'unary_only';
    } else if (layout.k === 2 && layout.c > 0) {
      mode = 'temporal_action';
    } else {
      const ch0Diag = chSeen.has(0) && !chNonDiag.has(0);
      const ch1Bin = chSeen.has(1) && chNonDiag.has(1);
      const ch0Bin = chSeen.has(0) && chNonDiag.has(0);
      if (ch0Diag && ch1Bin) mode = 'unary_and_binary';
      else if (ch0Diag) mode = 'unary_only';
      else if (ch0Bin && ch1Bin) mode = 'two_binary';
      else if (ch0Bin && !ch1Bin && ch0Collisions >= 3) {
        mode = 'mixed_ternary_rel';
        this.discoveryMode = 'mode2_invention';
      } else if (ch0Bin || ch1Bin) mode = 'binary_only';
      else mode = 'unary_only';
    }
    this.inferredMode = mode;

    let lastFact = '';
    let lastSymA = '';
    let lastSymOut = '';
    let lastCmdKey = 0;
    let lastChanged = false;
    let lastFixed = false;
    let lastNodes = new Set<string>();
    let lastEdgeKey = '';

    for (const f of this.rawFrames) {
      const { prefix, slots, trailing } = this.extractSlots(f.bits, activeCols, layout);
      let symA = '';
      let symOut = '';
      let fact = '';
      let cmdKey = f.actionId;

      if (mode === 'ternary_op' && layout.k === 4) {
        symA = this.symFor(slots[0]);
        const symB = this.symFor(slots[1]);
        const symC = this.symFor(slots[2]);
        symOut = this.symFor(slots[3]);
        this.ternaryMap.set(`${symA},${symB},${symC}`, symOut);
        fact = `H(${symA}, ${symB}, ${symC}) = ${symOut}`;
        lastNodes = new Set([symA, symB, symC, symOut]);
        lastEdgeKey = `${symA}->${symOut}`;
        lastChanged = true;
        lastFixed = false;
      } else if (mode === 'mixed_ternary_rel' && layout.k === 3) {
        symA = this.symFor(slots[0]);
        const symB = this.symFor(slots[1]);
        symOut = this.symFor(slots[2]);
        this.mixedRelTriples.push([symA, symB, symOut]);
        fact = `R(${symA}, ${symB}, ${symOut})`;
        lastNodes = new Set([symA, symB, symOut]);
        lastEdgeKey = `${symA}->${symOut}`;
        lastChanged = true;
        lastFixed = false;
      } else if (mode === 'unary_only' && layout.k === 2) {
        symA = this.symFor(slots[0]);
        symOut = this.symFor(slots[1]);
        this.unaryMap.set(symA, symOut);
        fact = `f(${symA}) = ${symOut}`;
        lastNodes = new Set([symA, symOut]);
        lastEdgeKey = `${symA}->${symOut}`;
        lastChanged = symA !== symOut;
        lastFixed = symA === symOut;
      } else if (mode === 'temporal_action') {
        symA = this.symFor(slots[0]);
        // Before Reduct removes trailing noise bit(s), blinking lamp splits observed post-states honestly
        symOut = this.symFor(layout.e > 0 && trailing ? `${slots[1]}|${trailing}` : slots[1]);
        const key = `${symA},${prefix}`;
        const prev = this.temporalMap.get(key);
        if (prev !== undefined) {
          if (prev !== symOut) this.temporalConflicts++;
          else this.temporalRepeats++;
        }
        this.temporalMap.set(key, symOut);
        fact = `R_T(${symA}, ${prefix}, ${symOut})`;
        lastNodes = new Set([symA, symOut]);
        lastEdgeKey = `${symA}->${symOut}`;
        lastChanged = symA !== symOut;
        lastFixed = symA === symOut;
      } else if (layout.k === 3) {
        const ch = prefix.length > 0 ? parseInt(prefix, 2) : 0;
        cmdKey = ch;
        symA = this.symFor(slots[0]);
        const symB = this.symFor(slots[1]);
        symOut = this.symFor(slots[2]);

        if (ch === 0 && !chNonDiag.has(0)) {
          this.unaryMap.set(symA, symOut);
          fact = `f(${symA}) = ${symOut}`;
          lastNodes = new Set([symA, symOut]);
          lastEdgeKey = `${symA}->${symOut}`;
          lastChanged = symA !== symOut;
          lastFixed = symA === symOut;
        } else {
          const table = ch === 0 ? this.bin0 : this.bin1;
          table.set(`${symA},${symB}`, symOut);
          const opSym = mode === 'two_binary' && ch === 1 ? '⊗' : '⊕';
          fact = `${symA} ${opSym} ${symB} = ${symOut}`;
          lastNodes = new Set([symA, symB, symOut]);
          lastEdgeKey = `${symA}->${symOut}`;
          lastChanged = true;
          lastFixed = false;
        }
      }

      if (fact && !this.diagramAtoms.includes(fact)) {
        this.diagramAtoms.unshift(fact);
        if (this.diagramAtoms.length > 60) this.diagramAtoms.pop();
      }
      lastFact = fact;
      lastSymA = symA;
      lastSymOut = symOut;
      lastCmdKey = cmdKey;
    }

    this.recentNodes = lastNodes;
    this.recentEdgeKey = lastEdgeKey;
    this.discoverConstants();

    // Once R_T is proved functional, format atoms using the definable 2-ary function δ(s, u) = s'
    if (mode === 'temporal_action' && this.hasDelta()) {
      const toDelta = (atom: string) =>
        atom.replace(/^R_T\(([^,]+),\s*([^,]+),\s*([^)]+)\)$/, 'δ($1, $2) = $3');
      this.diagramAtoms = this.diagramAtoms.map(toDelta);
      lastFact = toDelta(lastFact);
    }

    const lastFrame = this.rawFrames[this.rawFrames.length - 1];
    return {
      lastFact,
      lastPrimaryAtom: `P₀(${lastFrame.motorBits}, ${this.codec.getSnapshot().lastCodeBits.join('')})`,
      lastSymA,
      lastSymOut,
      lastCmdKey,
      lastChanged,
      lastFixed,
    };
  }

  /**
   * Passive observer mode (e.g. 10x10 astronomical telescope with zero motors):
   * buffers consecutive single sky frames w_{t-1} -> w_t instead of splitting [in, out].
   */
  private rebuildPassiveHistory(): ReturnType<UniversalAgent['rebuildFromLayout']> {
    const D = this.cartridge.rawDim;
    const slotKey = `passive:${D}`;
    if (this.activeSlotKey !== slotKey) {
      this.slotBitsToSym.clear();
      this.symCounter = 0;
      this.activeSlotWidth = D;
      this.activeSlotKey = slotKey;
    }

    this.domainAll.clear();
    this.unaryMap.clear();
    this.bin0.clear();
    this.bin1.clear();
    this.temporalMap.clear();
    this.temporalConflicts = 0;
    this.temporalRepeats = 0;
    this.diagramAtoms = [];

    let prevBits = this.passiveInitialBits;
    let lastFact = '';
    let lastSymA = '';
    let lastSymOut = '';
    let lastChanged = false;
    let lastFixed = false;
    let lastNodes = new Set<string>();
    let lastEdgeKey = '';

    for (const currBits of this.passivePeakSymbols) {
      if (prevBits !== null) {
        const symA = this.symFor(prevBits);
        const symOut = this.symFor(currBits);
        this.unaryMap.set(symA, symOut);
        const fact = `f(${symA}) = ${symOut}`;
        if (!this.diagramAtoms.includes(fact)) {
          this.diagramAtoms.unshift(fact);
          if (this.diagramAtoms.length > 60) this.diagramAtoms.pop();
        }
        lastFact = fact;
        lastSymA = symA;
        lastSymOut = symOut;
        lastNodes = new Set([symA, symOut]);
        lastEdgeKey = `${symA}->${symOut}`;
        lastChanged = symA !== symOut;
        lastFixed = symA === symOut;
      }
      prevBits = currBits;
    }

    this.recentNodes = lastNodes;
    this.recentEdgeKey = lastEdgeKey;
    const [cx, cy] = this.passiveLastCentroid;
    return {
      lastFact,
      lastPrimaryAtom: `CCD(${cx.toFixed(2)}, ${cy.toFixed(2)})`,
      lastSymA,
      lastSymOut,
      lastCmdKey: 0,
      lastChanged,
      lastFixed,
    };
  }

  public step(actionId = -1): void {
    const chosenId = actionId >= 0 ? actionId : this.selectNextAction();
    const motorReason = this.describeMotorReason(actionId, chosenId);
    const res = this.cartridge.step(chosenId);
    this.tick = res.tick;

    const bits = Array.from(res.rawField).map((v) => (v >= 0.5 ? 1 : 0));
    this.rawFrames.push({ actionId: res.actionId, motorBits: res.motorBits, bits });

    let pcaBitsStr = '';
    let pcaCodeInt = 0;
    let pcaBitsArr: number[] = [];
    let explainedVar10 = 1;
    let reconMse = 0;
    let pcaCollisions = 0;
    let opticsTriggered = false;
    let droppedNow: number[] = [];
    let reductTriggered = false;
    const prevMode = this.inferredMode;
    let rebuilt: ReturnType<UniversalAgent['rebuildFromLayout']>;

    if (this.cartridge.isPassive) {
      // Direct G×G CCD detector readout — NO 10-bit PCA squeeze, NO coordinate side-channel!
      const G = Math.max(1, Math.round(Math.sqrt(res.rawField.length)));
      const c = decodeCCDCentroid(res.rawField, G);
      if (this.passivePrevCentroid !== null) {
        this.opticalPairs.push({ prev: this.passivePrevCentroid, next: [c.x, c.y] });
      }
      this.passivePrevCentroid = [c.x, c.y];
      this.passiveLastFrame = Array.from(res.rawField);
      this.passiveLastCentroid = [c.x, c.y];
      this.passivePeakSymbols.push(`px_${c.peakRow}_${c.peakCol}`);

      this.inferredMode = 'unary_only';
      this.activeLayout = { c: 0, k: 2, L: res.rawField.length, e: 0, score: 1 };
      rebuilt = this.rebuildPassiveHistory();

      pcaBitsStr = `(${c.x.toFixed(3)}, ${c.y.toFixed(3)})`;
      pcaCodeInt = c.peakRow * G + c.peakCol;
    } else {
      const optPair = this.cartridge.readOpticalPair?.();
      if (optPair) this.opticalPairs.push(optPair);

      // Stage 2 -> 3: Raw binary field -> PCA 10-bit compression
      const pcaRes = this.codec.encode(res.rawField);
      const pcaSnap = this.codec.getSnapshot();
      pcaBitsArr = pcaRes.bits;
      pcaBitsStr = pcaRes.bits.join('');
      pcaCodeInt = pcaRes.codeInt;
      explainedVar10 = pcaSnap.totalExplained10;
      reconMse = pcaRes.reconMse;
      pcaCollisions = pcaSnap.collisionCount;

      if (
        !this.codec.isOpticsActive() &&
        this.tick >= 6 &&
        (pcaSnap.collisionCount >= 2 ||
          (pcaSnap.rawDim > 10 && pcaSnap.totalExplained10 < 0.96 && pcaSnap.collisionCount >= 1))
      ) {
        this.codec.setOpticsActive(true);
        this.opticsDepth = 2;
        opticsTriggered = true;
      }

      droppedNow = this.detectNoiseBits();
      reductTriggered = droppedNow.length > 0;
      this.activeLayout = this.inferLayout();
      rebuilt = this.rebuildFromLayout(this.activeLayout);
    }

    // Log primary pair & binary sensor frame
    this.primaryPairs.unshift({
      tick: this.tick,
      sentBits: res.motorBits,
      receivedBits: pcaBitsStr,
      codeInt: pcaCodeInt,
      symbolicAtom: rebuilt.lastFact,
    });
    if (this.primaryPairs.length > 30) this.primaryPairs.pop();

    const rawBitsStr = this.cartridge.isPassive
      ? `ПЗС ${Math.round(Math.sqrt(res.rawField.length))}×${Math.round(Math.sqrt(res.rawField.length))} → (${this.passiveLastCentroid[0].toFixed(3)}, ${this.passiveLastCentroid[1].toFixed(3)})`
      : bits.join('');
    const rawPreview = bits.slice(0, 8);
    const actionLabelRu = this.cartridge.getActionLabel(res.actionId, 'ru');
    const actionLabelEn = this.cartridge.getActionLabel(res.actionId, 'en');
    this.sensorLog.unshift({
      tick: this.tick,
      motorBits: res.motorBits,
      rawSummary: rawBitsStr.length > 22 ? `${rawBitsStr.slice(0, 22)}…` : rawBitsStr,
      rawFull: this.cartridge.isPassive ? rawBitsStr : bits.join(''),
      rawDim: res.rawField.length,
      pcaBits: pcaBitsStr,
      codeInt: pcaCodeInt,
      explainedPct: Math.round(explainedVar10 * 100),
      mse: reconMse,
      actionLabelRu,
      actionLabelEn,
      godsEyeLabel: res.godsEyeLabel,
    });
    if (this.sensorLog.length > 25) this.sensorLog.pop();

    // Update command registry (lost manual reconstruction)
    const curStat = this.cmdStats.get(rebuilt.lastCmdKey) ?? {
      uses: 0,
      changed: 0,
      fixed: 0,
      lastFact: '',
    };
    curStat.uses += 1;
    if (rebuilt.lastChanged) curStat.changed += 1;
    if (rebuilt.lastFixed) curStat.fixed += 1;
    curStat.lastFact = rebuilt.lastFact;
    this.cmdStats.set(rebuilt.lastCmdKey, curStat);
    this.lastCmdId = rebuilt.lastCmdKey;

    // Stage 5 & 6: Evaluate unified theory & track signature lattice transitions
    const facts = this.getFactCount();
    const { axioms, phase, signature } = this.evaluateSingleTheory();

    let sigExpanded = false;
    if (facts >= FACTS_REQUIRED_FOR_PACKING) {
      const lastSig = this.signatureHistory[this.signatureHistory.length - 1];
      if (!lastSig || lastSig.signature.join(',') !== signature.join(',')) {
        let kind: SignatureStep['kind'] = 'expand';
        let reasonRu = 'Расширение сигнатуры определимыми операциями / константами dcl(∅)';
        let reasonEn = 'Signature expanded with definable operators / constants in dcl(∅)';
        if (this.signatureHistory.length === 1) {
          kind = 'pack';
          reasonRu = `Порог ${FACTS_REQUIRED_FOR_PACKING} фактов пройден: первичная упаковка в Σ₁`;
          reasonEn = `Threshold of ${FACTS_REQUIRED_FOR_PACKING} facts reached: initial packing into Σ₁`;
        } else if (reductTriggered) {
          kind = 'reduct';
          reasonRu = `Редукт шумового бита (${droppedNow.map((b) => `bit#${b}`).join(', ')}): восстановление симметрий Aut`;
          reasonEn = `Reduct of noise bit (${droppedNow.map((b) => `bit#${b}`).join(', ')}): restoring Aut symmetries`;
        } else if (
          this.inferredMode === 'temporal_action' &&
          signature.includes('δ') &&
          lastSig &&
          !lastSig.signature.includes('δ')
        ) {
          kind = 'expand';
          sigExpanded = true;
          reasonRu = 'Доказана функциональность R_T → определимое расширение функцией перехода δ(s, u)';
          reasonEn = 'Functionality of R_T established → definitional expansion by transition function δ(s, u)';
        } else if (prevMode === 'unary_only' && this.inferredMode === 'unary_and_binary') {
          kind = 'expand';
          sigExpanded = true;
          reasonRu = 'Провал ∀-законов в {f} → экспансия сигнатуры вторым оператором F₂';
          reasonEn = 'Failure of ∀-laws in {f} → expanding signature with second operator F₂';
        } else if (lastSig && lastSig.signature.some((sym) => !signature.includes(sym))) {
          reasonRu = 'Символы предыдущей сигнатуры на текущей диаграмме не подтвердились';
          reasonEn = 'Symbols of the previous signature are not confirmed on the current diagram';
        } else if (lastSig && signature.length > lastSig.signature.length) {
          reasonRu = 'Расширение сигнатуры определимыми операциями / константами dcl(∅)';
          reasonEn = 'Signature expanded with definable operators / constants in dcl(∅)';
        }
        this.signatureHistory.push({
          tick: this.tick,
          signature: [...signature],
          kind,
          reasonRu,
          reasonEn,
        });
      }
    }

    let highlight: NarrativeEntry['highlight'];
    let theoryTextRu = '';
    let theoryTextEn = '';

    const newlyConfirmed = axioms.filter(
      (a) => a.status === 'confirmed_practice' && !this.confirmedIds.has(a.schema.id)
    );
    const newlyRefuted = axioms.filter(
      (a) => a.status === 'refuted' && !this.refutedIds.has(a.schema.id)
    );

    if (facts < FACTS_REQUIRED_FOR_PACKING) {
      theoryTextRu = `Накопление: ${facts}/${FACTS_REQUIRED_FOR_PACKING} уникальных фактов. Упаковка в формулы еще не запущена.`;
      theoryTextEn = `Accumulating: ${facts}/${FACTS_REQUIRED_FOR_PACKING} unique facts. Theory packing not started yet.`;
    } else if (!this.packingAnnounced) {
      this.packingAnnounced = true;
      highlight = 'packing_started';
      theoryTextRu = `Порог ${FACTS_REQUIRED_FOR_PACKING} фактов пройден! Сигнатура Σ = {${signature.join(', ')}} выведена вслепую из битового кадра.`;
      theoryTextEn = `Threshold of ${FACTS_REQUIRED_FOR_PACKING} facts reached! Signature Σ = {${signature.join(', ')}} inferred blindly from raw frames.`;
    } else if (sigExpanded) {
      highlight = 'packing_started';
      theoryTextRu = `Экспансия сигнатуры: законы в {f} опровергнуты, подключаю F₂ ⇒ Σ = {${signature.join(', ')}}.`;
      theoryTextEn = `Signature expansion: laws in {f} refuted, adding F₂ ⇒ Σ = {${signature.join(', ')}}.`;
    } else if (reductTriggered) {
      highlight = 'reduct';
      theoryTextRu = `Редукт: ${droppedNow.map((b) => `bit#${b}`).join(', ')} флуктуирует при неизменном контексте — удален из Σ_t.`;
      theoryTextEn = `Reduct: ${droppedNow.map((b) => `bit#${b}`).join(', ')} flips in identical contexts — dropped from Σ_t.`;
    } else if (newlyConfirmed.length > 0) {
      for (const a of newlyConfirmed) this.confirmedIds.add(a.schema.id);
      highlight = 'axiom_confirmed';
      const fList = newlyConfirmed.map((a) => a.schema.formula).join('; ');
      theoryTextRu = `Принято практикой (≥${CONFIRM_TRIALS_TARGET} проверок без опровержений): ${fList}.`;
      theoryTextEn = `Confirmed by practice (≥${CONFIRM_TRIALS_TARGET} unrefuted trials): ${fList}.`;
    } else if (newlyRefuted.length > 0) {
      for (const a of newlyRefuted) this.refutedIds.add(a.schema.id);
      highlight = 'axiom_refuted';
      const fList = newlyRefuted.map((a) => `${a.schema.formula} (${a.witness ?? 'контрпример'})`).join('; ');
      theoryTextRu = `Опровергнуто фактом: ${fList}. Доверие сброшено в 0%.`;
      theoryTextEn = `Refuted by observation: ${fList}. Confidence dropped to 0%.`;
    } else if (opticsTriggered) {
      highlight = 'optics';
      theoryTextRu = `10-битный канал PCA переполнен (${pcaCollisions} коллизий) — включена оптика уточнения.`;
      theoryTextEn = `10-bit PCA bottleneck saturated (${pcaCollisions} collisions) — optical refinement enabled.`;
    } else {
      const testingCount = axioms.filter((a) => a.status === 'testing').length;
      const confCount = axioms.filter((a) => a.status === 'confirmed_practice').length;
      const prunedCount = axioms.filter(
        (a) => a.status === 'derived_lean' || a.status === 'impossible_lean'
      ).length;
      const prunedNoteRu = prunedCount > 0 ? `, отсечено Lean 4: ${prunedCount}` : '';
      const prunedNoteEn = prunedCount > 0 ? `, Lean 4 pruned: ${prunedCount}` : '';
      theoryTextRu = `Тестирование открытой теории (Σ={${signature.join(', ')}}): подтверждено ${confCount}, проверяется ${testingCount} аксиом${prunedNoteRu}.`;
      theoryTextEn = `Testing discovered theory (Σ={${signature.join(', ')}}): ${confCount} confirmed, ${testingCount} under test${prunedNoteEn}.`;
    }

    this.lastPacket = {
      tick: this.tick,
      motorBits: res.motorBits,
      motorReasonRu: motorReason.ru,
      motorReasonEn: motorReason.en,
      rawPreview,
      rawDim: res.rawField.length,
      pcaBits: pcaBitsArr,
      pcaCodeInt,
      explainedVar10,
      primaryAtomBits: rebuilt.lastPrimaryAtom,
      symbolicFact: rebuilt.lastFact,
      phaseAfter: phase,
    };

    const gSide = Math.max(1, Math.round(Math.sqrt(res.rawField.length)));
    const rawPreviewStr = rawBitsStr.length > 24 ? `${rawBitsStr.slice(0, 24)}…` : rawBitsStr;
    this.narrative.unshift({
      tick: this.tick,
      phase,
      motorTextRu: this.cartridge.isPassive
        ? `Буфер эпох (${motorReason.ru})`
        : `Отправил u_t = ${res.motorBits} (${motorReason.ru})`,
      motorTextEn: this.cartridge.isPassive
        ? `Epoch buffer (${motorReason.en})`
        : `Sent u_t = ${res.motorBits} (${motorReason.en})`,
      sensorTextRu: this.cartridge.isPassive
        ? `ПЗС ${gSide}×${gSide} (${res.rawField.length} пикс.) → центроид ${pcaBitsStr}`
        : `Датчик: битовый кадр w_t (${res.rawField.length} бит) [${rawPreviewStr}]`,
      sensorTextEn: this.cartridge.isPassive
        ? `CCD ${gSide}×${gSide} (${res.rawField.length} px) → centroid ${pcaBitsStr}`
        : `Detector: ${res.rawField.length}-bit frame w_t [${rawPreviewStr}]`,
      memoryTextRu: `Записано ${rebuilt.lastPrimaryAtom} ⇒ ${rebuilt.lastFact}`,
      memoryTextEn: `Stored ${rebuilt.lastPrimaryAtom} ⇒ ${rebuilt.lastFact}`,
      theoryTextRu,
      theoryTextEn,
      actionLabelRu,
      actionLabelEn,
      godsEyeLabel: res.godsEyeLabel,
      highlight,
    });
    if (this.narrative.length > 50) this.narrative.pop();
  }

  public runSteps(n: number): void {
    for (let i = 0; i < n; i++) this.step(-1);
  }

  private discoverConstants(): void {
    this.c0Sym = null;
    this.c1Sym = null;

    const checkNeutral = (table: Map<string, string>, forbid?: string | null): string | null => {
      const score = new Map<string, number>();
      const fails = new Set<string>();
      for (const [k, z] of table) {
        const [x, y] = k.split(',');
        if (x === forbid || y === forbid) continue;
        if (z === x) score.set(y, (score.get(y) ?? 0) + 1);
        else fails.add(y);
        if (z === y) score.set(x, (score.get(x) ?? 0) + 1);
        else fails.add(x);
      }
      let best: string | null = null;
      let bestS = 0;
      for (const [sym, sc] of score) {
        if (!fails.has(sym) && sc > bestS && sym !== forbid) {
          bestS = sc;
          best = sym;
        }
      }
      return bestS >= 2 ? best : null;
    };

    if (this.inferredMode === 'binary_only' || this.inferredMode === 'two_binary') {
      if (this.bin0.size >= 4) this.c0Sym = checkNeutral(this.bin0);
      if (this.bin1.size >= 4 && this.c0Sym) this.c1Sym = checkNeutral(this.bin1, this.c0Sym);
    } else if (this.inferredMode === 'unary_and_binary' && this.bin1.size >= 6) {
      // Semigroup unit atom c₁ ∈ dcl(∅): not in image(F₂), has F₂(s,s) observed,
      // and maximal participation in non-diagonal pairs F₂(a, s) / F₂(s, a)
      const imageF2 = new Set(this.bin1.values());
      const nonDiagCount = new Map<string, number>();
      const hasSelf = new Set<string>();
      for (const [k] of this.bin1) {
        const [a, b] = k.split(',');
        if (a === b) {
          hasSelf.add(a);
        } else {
          nonDiagCount.set(a, (nonDiagCount.get(a) ?? 0) + 1);
          nonDiagCount.set(b, (nonDiagCount.get(b) ?? 0) + 1);
        }
      }
      let bestAtom: string | null = null;
      let bestScore = -1;
      for (const s of hasSelf) {
        if (imageF2.has(s)) continue;
        const sc = nonDiagCount.get(s) ?? 0;
        if (sc > bestScore) {
          bestScore = sc;
          bestAtom = s;
        }
      }
      if (bestAtom && bestScore >= 1) this.c1Sym = bestAtom;
    }
  }

  private computeConfidence(trials: number, refuted: boolean): number {
    if (refuted) return 0;
    if (trials <= 0) return 0;
    return Math.min(0.99, 1 - 1 / (trials + 1));
  }

  private makeAxiom(
    schema: AxiomSchema,
    trials: number,
    refuted: boolean,
    forceConfirmed: boolean,
    witness?: string
  ): TheoryAxiomState {
    if (this.getFactCount() < FACTS_REQUIRED_FOR_PACKING) {
      return {
        schema,
        status: 'waiting_data',
        trials: 0,
        confirmTarget: CONFIRM_TRIALS_TARGET,
        confidence: 0,
      };
    }
    const status: AxiomStatus = refuted
      ? 'refuted'
      : forceConfirmed || trials >= CONFIRM_TRIALS_TARGET
      ? 'confirmed_practice'
      : trials > 0
      ? 'testing'
      : 'waiting_data';
    const effectiveTrials = forceConfirmed ? Math.max(trials, CONFIRM_TRIALS_TARGET) : trials;
    return {
      schema,
      status,
      trials: effectiveTrials,
      confirmTarget: CONFIRM_TRIALS_TARGET,
      confidence: this.computeConfidence(effectiveTrials, refuted),
      witness,
    };
  }

  private evalUnaryAxioms(axioms: TheoryAxiomState[]): { fixedCount: number; fixedPt: string | null } {
    let fixedPt: string | null = null;
    let fixedCount = 0;
    for (const [x, y] of this.unaryMap) {
      if (x === y) {
        fixedCount++;
        fixedPt = x;
      }
    }

    let hasNonFixedEdge = false;
    for (const [x, y] of this.unaryMap) {
      if (x !== y) {
        hasNonFixedEdge = true;
        break;
      }
    }
    const domainNonEmpty = this.domainAll.size > 0;
    const unaryOrder = [
      'u_fixed_point',
      'u_cycle3',
      'u_idempotent',
      'u_involution',
      'u_order4',
      'u_no_fixed',
    ];
    const unarySchemas = unaryOrder
      .map((id) => AXIOM_LIBRARY.find((a) => a.id === id))
      .filter((s): s is AxiomSchema => Boolean(s));

    for (const schema of unarySchemas) {
      const pruned = checkUnaryPreGate(
        schema,
        axioms,
        hasNonFixedEdge,
        domainNonEmpty,
        CONFIRM_TRIALS_TARGET
      );
      if (pruned) {
        axioms.push(pruned);
        continue;
      }
      if (schema.id === 'u_fixed_point') {
        if (fixedCount >= 1) {
          axioms.push(this.makeAxiom(schema, fixedCount, false, true, fixedPt ?? undefined));
        } else {
          axioms.push(this.makeAxiom(schema, 0, false, false));
        }
      } else if (schema.id === 'u_no_fixed') {
        if (fixedCount >= 1 && fixedPt) {
          axioms.push(this.makeAxiom(schema, 0, true, false, `f(${fixedPt})=${fixedPt}`));
        } else {
          axioms.push(this.makeAxiom(schema, this.unaryMap.size, false, false));
        }
      } else if (schema.id === 'u_involution') {
        let trials = 0;
        let bad: string | undefined;
        for (const [x, fx] of this.unaryMap) {
          const f2 = this.unaryMap.get(fx);
          if (f2 !== undefined) {
            if (f2 === x) trials++;
            else bad = `f²(${x})=${f2}`;
          }
        }
        axioms.push(this.makeAxiom(schema, trials, Boolean(bad), false, bad));
      } else if (schema.id === 'u_order4') {
        let trials = 0;
        let bad: string | undefined;
        for (const [x, fx] of this.unaryMap) {
          const f2 = this.unaryMap.get(fx);
          const f3 = f2 !== undefined ? this.unaryMap.get(f2) : undefined;
          const f4 = f3 !== undefined ? this.unaryMap.get(f3) : undefined;
          if (f4 !== undefined) {
            if (f4 === x) trials++;
            else bad = `f⁴(${x})=${f4}`;
          }
        }
        axioms.push(this.makeAxiom(schema, trials, Boolean(bad), false, bad));
      } else if (schema.id === 'u_idempotent') {
        let trials = 0;
        let bad: string | undefined;
        for (const [x, fx] of this.unaryMap) {
          const f2 = this.unaryMap.get(fx);
          if (f2 !== undefined) {
            if (f2 === fx) trials++;
            else bad = `f²(${x})=${f2}≠${fx}`;
          }
        }
        axioms.push(this.makeAxiom(schema, trials, Boolean(bad), false, bad));
      } else if (schema.id === 'u_cycle3') {
        let cycleWitness: string | undefined;
        for (const [x, fx] of this.unaryMap) {
          if (fx === x) continue;
          const f2 = this.unaryMap.get(fx);
          const f3 = f2 !== undefined ? this.unaryMap.get(f2) : undefined;
          if (f3 === x) {
            cycleWitness = `${x}→${fx}→${f2}→${x}`;
            break;
          }
        }
        axioms.push(this.makeAxiom(schema, cycleWitness ? CONFIRM_TRIALS_TARGET : 0, false, Boolean(cycleWitness), cycleWitness));
      }
    }

    return { fixedCount, fixedPt };
  }

  private evalBinaryLaws(table: Map<string, string>, objs: string[], axioms: TheoryAxiomState[]): void {
    const powTable = (tbl: Map<string, string>, x: string, k: number): string | undefined => {
      let cur = x;
      for (let i = 1; i < k; i++) {
        const nxt = tbl.get(`${cur},${x}`);
        if (!nxt) return undefined;
        cur = nxt;
      }
      return cur;
    };

    for (const schema of AXIOM_LIBRARY.filter((a) => a.kind === 'binary_op')) {
      const prePruned = checkBinaryPreGate(schema, axioms, CONFIRM_TRIALS_TARGET);
      if (prePruned) {
        axioms.push(prePruned);
        continue;
      }
      if (schema.id === 'b_comm') {
        let trials = 0;
        let bad: string | undefined;
        for (const [k, z] of table) {
          const [a, b] = k.split(',');
          if (a === b) continue;
          const sw = table.get(`${b},${a}`);
          if (sw !== undefined) {
            if (sw === z) trials++;
            else bad = `${a},${b}`;
          }
        }
        axioms.push(this.makeAxiom(schema, trials, Boolean(bad), false, bad));
      } else if (schema.id === 'b_noncomm') {
        let witness: string | undefined;
        for (const [k, z] of table) {
          const [a, b] = k.split(',');
          if (a === b) continue;
          const sw = table.get(`${b},${a}`);
          if (sw !== undefined && sw !== z) {
            witness = `${a}⊕${b}=${z}≠${sw}=${b}⊕${a}`;
            break;
          }
        }
        axioms.push(
          this.makeAxiom(
            schema,
            witness ? CONFIRM_TRIALS_TARGET : 0,
            false,
            Boolean(witness),
            witness
          )
        );
      } else if (schema.id === 'b_neutral') {
        const neutral = this.inferredMode === 'unary_and_binary' ? null : this.c0Sym;
        if (this.inferredMode !== 'unary_and_binary') {
          axioms.push(this.makeAxiom(schema, neutral ? CONFIRM_TRIALS_TARGET : 0, false, Boolean(neutral), neutral ?? undefined));
        }
      } else if (schema.id === 'b_inverse') {
        if (this.c0Sym && this.inferredMode !== 'unary_and_binary') {
          let invHits = 0;
          let bad: string | undefined;
          const targetObjs = objs.slice(0, 16);
          for (const x of targetObjs) {
            let hasInv = false;
            let knownRow = 0;
            for (const y of objs) {
              const xy = table.get(`${x},${y}`);
              const yx = table.get(`${y},${x}`);
              if (xy !== undefined) {
                knownRow++;
                if (xy === this.c0Sym && yx === this.c0Sym) {
                  hasInv = true;
                  break;
                }
              }
            }
            if (hasInv) invHits++;
            else if (knownRow === objs.length && objs.length <= 12) {
              bad = `¬∃y ${x}⊕y=c₀`;
              break;
            }
          }
          const fullConfirmed = objs.length <= 12 && invHits >= objs.length && !bad;
          axioms.push(
            this.makeAxiom(
              schema,
              invHits,
              Boolean(bad),
              fullConfirmed,
              bad ?? (invHits > 0 ? `${invHits}/${objs.length} обратимы` : undefined)
            )
          );
        }
      } else if (schema.id === 'b_cancel') {
        const byZ = new Map<string, [string, string][]>();
        for (const [k, out] of table) {
          const [x, z] = k.split(',');
          let arr = byZ.get(z);
          if (!arr) {
            arr = [];
            byZ.set(z, arr);
          }
          if (arr.length < 12) arr.push([x, out]);
        }
        let trials = 0;
        let bad: string | undefined;
        for (const [z, entries] of byZ) {
          for (let i = 0; i < entries.length && !bad; i++) {
            for (let j = i + 1; j < entries.length; j++) {
              if (entries[i][0] !== entries[j][0]) {
                if (entries[i][1] === entries[j][1]) {
                  bad = `${entries[i][0]}⊕${z}=${entries[j][0]}⊕${z}`;
                  break;
                }
                trials++;
              }
            }
          }
        }
        axioms.push(this.makeAxiom(schema, trials, Boolean(bad), false, bad));
      } else if (schema.id === 'b_assoc') {
        let trials = 0;
        let bad: string | undefined;
        for (const [k1, ab] of table) {
          const [a, b] = k1.split(',');
          for (const c of objs.slice(0, 10)) {
            const bc = table.get(`${b},${c}`);
            if (!bc) continue;
            const lhs = table.get(`${ab},${c}`);
            const rhs = table.get(`${a},${bc}`);
            if (lhs !== undefined && rhs !== undefined) {
              if (lhs === rhs) trials++;
              else bad = `${a},${b},${c}`;
            }
          }
        }
        axioms.push(this.makeAxiom(schema, trials, Boolean(bad), false, bad));
      } else if (schema.id === 'b_diag_exp' && this.c0Sym && this.inferredMode !== 'unary_and_binary') {
        let foundK: number | null = null;
        let hits = 0;
        for (let k = 2; k <= 8; k++) {
          let h = 0;
          let ok = true;
          for (const x of objs.slice(0, 20)) {
            const p = powTable(table, x, k);
            if (p !== undefined) {
              if (p === this.c0Sym) h++;
              else {
                ok = false;
                break;
              }
            }
          }
          if (ok && h >= 2) {
            foundK = k;
            hits = h;
            break;
          }
        }
        axioms.push(this.makeAxiom(schema, hits, false, foundK !== null && hits >= 4, foundK ? `k=${foundK}` : undefined));
      }
    }
  }

  private evaluateSingleTheory(): {
    axioms: TheoryAxiomState[];
    phase: TheoryPhase;
    signature: string[];
    discoveries: string[];
    autLabel: string;
    verdictBanner?: UniversalSnapshot['verdictBanner'];
  } {
    const facts = this.getFactCount();
    const objs = Array.from(this.domainAll);
    const discoveries: string[] = [];
    const signature: string[] = ['=', 'P₀'];
    let autLabel = `${Math.max(1, objs.length)}!`;
    let verdictBanner: UniversalSnapshot['verdictBanner'];
    this.discoveredFocus = undefined;

    if (facts < FACTS_REQUIRED_FOR_PACKING && this.opticalPairs.length < 6) {
      const relevantSchemas = AXIOM_LIBRARY.filter((a) =>
        this.inferredMode === 'unary_only'
          ? a.kind === 'unary_transition'
          : this.inferredMode === 'temporal_action'
          ? a.kind === 'temporal_action'
          : this.inferredMode === 'unary_and_binary'
          ? a.kind === 'unary_transition' || a.kind === 'unary_and_binary'
          : a.kind === 'binary_op' || a.kind === 'two_binary_ops'
      );
      return {
        axioms: relevantSchemas.map((s) => this.makeAxiom(s, 0, false, false)),
        phase: 'accumulating',
        signature,
        discoveries,
        autLabel,
      };
    }

    const axioms: TheoryAxiomState[] = [];

    if (this.inferredMode === 'unary_only') {
      signature.push('f(x)');
      const { fixedCount, fixedPt } = this.evalUnaryAxioms(axioms);
      if (fixedCount === 1 && fixedPt) {
        signature.push(`c₀=${fixedPt}`);
        discoveries.push(`c₀ = ${fixedPt} ∈ dcl(∅)`);
      } else if (fixedCount >= 2) {
        signature.push('Fix(x)');
        discoveries.push(`Fix(f): ${fixedCount} точек`);
      }
      autLabel = fixedCount === 1 ? '2^k·k!' : `${objs.length}!`;
    } else if (this.inferredMode === 'unary_and_binary') {
      signature.push('f(x)', '⊕');
      if (this.c1Sym) {
        signature.push(`c₁=${this.c1Sym}`);
        discoveries.push(`c₁ = ${this.c1Sym} ∈ dcl(∅) (атом ¬∃u,v u⊕v=c₁)`);
      }
      autLabel = this.c1Sym ? '1 (жесткая)' : `${objs.length}!`;

      this.evalUnaryAxioms(axioms);
      this.evalBinaryLaws(this.bin1, objs, axioms);

      // 1. Unit indecomposability (Peano axiom: c1 is not a sum)
      const atomSchema = AXIOM_LIBRARY.find((a) => a.id === 'ub_atom_indecomposable');
      if (atomSchema && this.c1Sym) {
        let trials = 0;
        let bad: string | undefined;
        for (const [k, sum] of this.bin1) {
          if (sum === this.c1Sym) {
            bad = `${k.replace(',', '⊕')}=c₁`;
            break;
          }
          trials++;
        }
        axioms.push(
          this.makeAxiom(
            atomSchema,
            trials,
            Boolean(bad),
            false,
            bad ?? (trials > 0 ? `c₁=${this.c1Sym} ∉ Im(⊕)` : undefined)
          )
        );
      }

      // 2. Torsion-free / no additive zero or loop: x ⊕ y ≠ x
      const tfSchema = AXIOM_LIBRARY.find((a) => a.id === 'ub_torsion_free');
      if (tfSchema) {
        let trials = 0;
        let bad: string | undefined;
        for (const [k, sum] of this.bin1) {
          const [x, y] = k.split(',');
          if (sum === x || sum === y) {
            bad = `${x}⊕${y}=${sum}`;
            break;
          }
          trials++;
        }
        axioms.push(this.makeAxiom(tfSchema, trials, Boolean(bad), false, bad));
      }

      // 3. Genuine blind term synthesis over {f, ⊕, c₁} (NO hardcoded 3x+1 formula!)
      const synthesized = synthesizeDiscreteFunctionLaw(
        this.unaryMap,
        this.bin1,
        this.c1Sym,
        CONFIRM_TRIALS_TARGET
      );
      axioms.push(...synthesized);

      // 4. Inductive Π₂ orbit convergence hypothesis: ∀x ∃k (fᵏ(x) = c₁)
      const orbSchema = AXIOM_LIBRARY.find((a) => a.id === 'ub_orbit_attractor');
      if (orbSchema && this.c1Sym) {
        let trials = 0;
        let bad: string | undefined;
        const maxSteps = this.unaryMap.size + 1;
        for (const start of this.unaryMap.keys()) {
          let cur: string | undefined = start;
          const visited = new Set<string>();
          for (let step = 0; step < maxSteps && cur !== undefined; step++) {
            if (cur === this.c1Sym) {
              trials++;
              break;
            }
            if (visited.has(cur)) {
              bad = `цикл из ${start} миновал ${this.c1Sym}`;
              break;
            }
            visited.add(cur);
            cur = this.unaryMap.get(cur);
          }
          if (bad) break;
        }
        axioms.push(
          this.makeAxiom(
            orbSchema,
            trials,
            Boolean(bad),
            false,
            bad ?? (trials > 0 ? `${trials} орбит → ${this.c1Sym}` : undefined)
          )
        );
      }
    } else if (this.inferredMode === 'binary_only') {
      if (this.bin0.size > 0 || this.bin1.size > 0) signature.push('⊕');
      if (this.c0Sym) {
        signature.push(`c₀=${this.c0Sym}`);
        discoveries.push(`c₀ = ${this.c0Sym} ∈ dcl(∅)`);
      }
      this.evalBinaryLaws(this.bin0.size > 0 ? this.bin0 : this.bin1, objs, axioms);
      // Mode II-B fallback: when associativity fails (e.g. Loop₈), search depth-≤2 identities
      const assocAx = axioms.find((a) => a.schema.id === 'b_assoc');
      if (assocAx?.status === 'refuted') {
        this.discoveryMode = 'mode2_invention';
        const fallback = synthesizeBinaryFallbackLaws(
          this.bin0.size > 0 ? this.bin0 : this.bin1,
          objs,
          this.c0Sym,
          CONFIRM_TRIALS_TARGET
        );
        axioms.push(...fallback);
      }
    } else if (this.inferredMode === 'ternary_op') {
      this.discoveryMode = 'mode2_invention';
      signature.push('H');
      if (this.droppedNoiseBits.size > 0) {
        const list = Array.from(this.droppedNoiseBits)
          .sort((a, b) => a - b)
          .map((b) => `bit#${b}`)
          .join(', ');
        discoveries.push(`Редукт: ${list} удален`);
      }
      autLabel = 'PGL(2,ℂ)';
      const tLaws = synthesizeTernaryEquationalLaws(this.ternaryMap, CONFIRM_TRIALS_TARGET);
      axioms.push(...tLaws);
    } else if (this.inferredMode === 'mixed_ternary_rel') {
      this.discoveryMode = 'mode2_invention';
      signature.push('R');
      discoveries.push(`Коллизии в R(x,y,?): ${this.mixedRelCollisions} → запуск Режима II`);
      const split = discoverMixedRingSplitting(this.mixedRelTriples, objs, CONFIRM_TRIALS_TARGET);
      axioms.push(...split.axioms);
      if (split.success && split.c0 && split.c1) {
        this.c0Sym = split.c0;
        this.c1Sym = split.c1;
        signature.push('⊕_inv', '⊗_inv', `c₀=${split.c0}`, `c₁=${split.c1}`);
        autLabel = '1 (жесткая)';
        discoveries.push(`c₀=${split.c0}, c₁=${split.c1} ∈ dcl(∅)`);
        // Verify distributivity on the Mode-II invented tables (invBin0, invBin1)
        const distSchema = AXIOM_LIBRARY.find((a) => a.id === 't_dist');
        if (distSchema) {
          let trials = 0;
          let bad: string | undefined;
          for (const [yzKey, yz] of split.invBin0) {
            const [y, z] = yzKey.split(',');
            for (const x of objs.slice(0, 12)) {
              const xy = split.invBin1.get(`${x},${y}`);
              const xz = split.invBin1.get(`${x},${z}`);
              if (!xy || !xz) continue;
              const lhs = split.invBin1.get(`${x},${yz}`);
              const rhs = split.invBin0.get(`${xy},${xz}`);
              if (lhs !== undefined && rhs !== undefined) {
                if (lhs === rhs) trials++;
                else bad = `${x},${y},${z}`;
              }
            }
          }
          axioms.push(this.makeAxiom(distSchema, trials, Boolean(bad), false, bad));
        }
        // Check unit halving on invented addition table ⊕_inv
        let diagChecked = 0;
        let divWitness: string | undefined;
        for (const [k, z] of split.invBin0) {
          const [a, b] = k.split(',');
          if (a !== b) continue;
          diagChecked++;
          if (z === split.c1) {
            divWitness = `φ₊(${a},${a})=c₁`;
            break;
          }
        }
        if (divWitness) {
          axioms.push(this.makeAxiom(DIVISIBLE_SCHEMA, CONFIRM_TRIALS_TARGET, false, true, divWitness));
        } else if (diagChecked >= 3) {
          axioms.push(
            this.makeAxiom(
              DIVISIBLE_SCHEMA,
              diagChecked,
              true,
              false,
              `проверено ${diagChecked} диагоналей φ₊(y,y)≠c₁`
            )
          );
        }
      }
    } else if (this.inferredMode === 'two_binary') {
      if (this.bin0.size > 0) signature.push('⊕');
      if (this.bin1.size > 0) signature.push('⊗');
      if (this.c0Sym) {
        signature.push(`c₀=${this.c0Sym}`);
        discoveries.push(`c₀ = ${this.c0Sym} ∈ dcl(∅)`);
      }
      if (this.c1Sym) {
        signature.push(`c₁=${this.c1Sym}`);
        discoveries.push(`c₁ = ${this.c1Sym} ∈ dcl(∅)`);
      }
      autLabel = objs.length <= 4 ? '≤2' : objs.length <= 8 ? '1..4' : 'через φₖ';

      const powTable = (tbl: Map<string, string>, x: string, k: number): string | undefined => {
        let cur = x;
        for (let i = 1; i < k; i++) {
          const nxt = tbl.get(`${cur},${x}`);
          if (!nxt) return undefined;
          cur = nxt;
        }
        return cur;
      };

      this.evalBinaryLaws(this.bin0, objs, axioms);
      const diagExpAx = axioms.find((a) => a.schema.id === 'b_diag_exp');
      if (diagExpAx?.witness?.startsWith('k=')) {
        discoveries.push(`char(F₁) = ${diagExpAx.witness.slice(2)}`);
      }

      // Two-op laws on (F1, F2) — evaluate t_dist BEFORE t_absorber so Lean 4 can derive absorber!
      const twoBinOrder = ['t_dist', 't_absorber', 't_zero_div', 't_unit_inv', 't_def_auto'];
      const twoBinSchemas = twoBinOrder
        .map((id) => AXIOM_LIBRARY.find((a) => a.id === id))
        .filter((s): s is AxiomSchema => Boolean(s));
      for (const schema of twoBinSchemas) {
        const pruned = checkTwoBinaryPreGate(
          schema,
          axioms,
          this.c0Sym,
          this.c1Sym,
          CONFIRM_TRIALS_TARGET
        );
        if (pruned) {
          axioms.push(pruned);
          continue;
        }
        if (schema.id === 't_absorber' && this.c0Sym) {
          let trials = 0;
          let bad: string | undefined;
          for (const x of objs) {
            const v = this.bin1.get(`${x},${this.c0Sym}`);
            if (v !== undefined) {
              if (v === this.c0Sym) trials++;
              else bad = x;
            }
          }
          axioms.push(this.makeAxiom(schema, trials, Boolean(bad), trials >= 4 && !bad, bad));
        } else if (schema.id === 't_dist') {
          let trials = 0;
          let bad: string | undefined;
          for (const [yzKey, yz] of this.bin0) {
            const [y, z] = yzKey.split(',');
            for (const x of objs.slice(0, 12)) {
              const xy = this.bin1.get(`${x},${y}`);
              const xz = this.bin1.get(`${x},${z}`);
              if (!xy || !xz) continue;
              const lhs = this.bin1.get(`${x},${yz}`);
              const rhs = this.bin0.get(`${xy},${xz}`);
              if (lhs !== undefined && rhs !== undefined) {
                if (lhs === rhs) trials++;
                else bad = `${x},${y},${z}`;
              }
            }
          }
          axioms.push(this.makeAxiom(schema, trials, Boolean(bad), false, bad));
        } else if (schema.id === 't_zero_div' && this.c0Sym) {
          let witness: string | undefined;
          for (const [k, z] of this.bin1) {
            const [x, y] = k.split(',');
            if (x !== this.c0Sym && y !== this.c0Sym) {
              if (z === this.c0Sym) {
                witness = `F₂(${x},${y})=c₀`;
                discoveries.push(`делитель нуля: ${x}`);
                break;
              }
            }
          }
          const refutedAll = !witness && objs.length <= 4 && this.bin1.size >= 16;
          axioms.push(
            this.makeAxiom(
              schema,
              witness ? CONFIRM_TRIALS_TARGET : 0,
              refutedAll,
              Boolean(witness),
              witness ?? (refutedAll ? '∀x,y≠c₀ F₂(x,y)≠c₀' : undefined)
            )
          );
        } else if (schema.id === 't_unit_inv' && this.c0Sym && this.c1Sym) {
          let invCount = 0;
          let missingRow: string | undefined;
          for (const x of objs.slice(0, 16)) {
            if (x === this.c0Sym) continue;
            let found = false;
            let rowKnown = 0;
            for (const y of objs) {
              const v = this.bin1.get(`${x},${y}`);
              if (v !== undefined) {
                rowKnown++;
                if (v === this.c1Sym) {
                  found = true;
                  break;
                }
              }
            }
            if (found) invCount++;
            else if (rowKnown === objs.length) missingRow = x;
          }
          axioms.push(
            this.makeAxiom(
              schema,
              invCount,
              Boolean(missingRow),
              objs.length <= 4 && invCount >= 3 && !missingRow,
              missingRow ? `¬∃y F₂(${missingRow},y)=c₁` : undefined
            )
          );
        } else if (schema.id === 't_def_auto') {
          let foundK: number | null = null;
          let hits = 0;
          for (let k = 2; k <= 6; k++) {
            let h = 0;
            let bad = false;
            let nonId = false;
            for (const [abKey, ab] of this.bin0) {
              const [a, b] = abKey.split(',');
              const pa = powTable(this.bin1, a, k);
              const pb = powTable(this.bin1, b, k);
              const pab = powTable(this.bin1, ab, k);
              if (pa && pb && pab) {
                const rhs = this.bin0.get(`${pa},${pb}`);
                if (rhs !== undefined) {
                  if (pa !== a) nonId = true;
                  if (rhs === pab) h++;
                  else {
                    bad = true;
                    break;
                  }
                }
              }
            }
            if (!bad && nonId && h >= 2) {
              foundK = k;
              hits = h;
              discoveries.push(`φ_${k}(x)=x^${k} ∈ Aut(M)`);
              break;
            }
          }
          if (foundK !== null) {
            axioms.push(this.makeAxiom(schema, hits, false, hits >= 4, `φ_${foundK}(x)=F₂^${foundK}(x)`));
          }
        }
      }

      // Pure diagonal search for ∃y F₁(y, y) = c₁ (NO witness hint bit!)
      if (this.c0Sym && this.c1Sym) {
        const divPruned = checkTwoBinaryPreGate(
          DIVISIBLE_SCHEMA,
          axioms,
          this.c0Sym,
          this.c1Sym,
          CONFIRM_TRIALS_TARGET
        );
        if (divPruned) {
          axioms.push(divPruned);
        } else {
          let diagChecked = 0;
          let divWitness: string | undefined;
          for (const [k, z] of this.bin0) {
            const [a, b] = k.split(',');
            if (a !== b) continue;
            diagChecked++;
            if (z === this.c1Sym) {
              divWitness = `F₁(${a},${a})=c₁`;
              break;
            }
          }
          if (divWitness) {
            discoveries.push(`∃y (y+y=c₁): ${divWitness}`);
            axioms.push(this.makeAxiom(DIVISIBLE_SCHEMA, CONFIRM_TRIALS_TARGET, false, true, divWitness));
          } else if (diagChecked >= 5) {
            discoveries.push('¬∃y (y+y=c₁)');
            axioms.push(
              this.makeAxiom(
                DIVISIBLE_SCHEMA,
                diagChecked,
                true,
                false,
                `проверено ${diagChecked} диагоналей F₁(y,y)≠c₁`
              )
            );
          }
        }
      }
    } else if (this.inferredMode === 'temporal_action') {
      signature.push('R_T');
      const deltaReady = this.hasDelta();
      if (deltaReady) {
        signature.push('δ');
        discoveries.push('δ(s, u) определена из функционального R_T');
      }
      if (this.activeLayout && this.activeLayout.e === 1 && this.droppedNoiseBits.size === 0) {
        signature.push(`bit#${this.cartridge.rawDim - 1}`);
      } else if (this.droppedNoiseBits.size > 0) {
        const list = Array.from(this.droppedNoiseBits)
          .sort((a, b) => a - b)
          .map((b) => `bit#${b}`)
          .join(', ');
        discoveries.push(`Редукт: ${list} удален`);
      }
      autLabel = this.droppedNoiseBits.size > 0 ? 'восстановлен' : 'разбит шумовым битом';

      // Collect per-command stats directly from temporalMap
      const edgesByU = new Map<string, [string, string][]>();
      const statesSet = new Set<string>();
      for (const [k, nxt] of this.temporalMap) {
        const [s, u] = k.split(',');
        statesSet.add(s);
        statesSet.add(nxt);
        let list = edgesByU.get(u);
        if (!list) {
          list = [];
          edgesByU.set(u, list);
        }
        list.push([s, nxt]);
      }

      const detSchema = AXIOM_LIBRARY.find((a) => a.id === 'act_deterministic');
      if (detSchema) {
        axioms.push(
          this.makeAxiom(
            detSchema,
            this.temporalRepeats,
            this.temporalConflicts > 0,
            false,
            this.temporalConflicts > 0
              ? `конфликтов: ${this.temporalConflicts}`
              : this.temporalRepeats > 0
              ? `повторов (s,u): ${this.temporalRepeats}`
              : undefined
          )
        );
      }

      const revSchema = AXIOM_LIBRARY.find((a) => a.id === 'act_reversible');
      if (revSchema) {
        if (!deltaReady) {
          axioms.push(this.makeAxiom(revSchema, 0, false, false));
        } else {
          let rev = 0;
          const pairHits = new Map<string, number>();
          for (const [k, nxt] of this.temporalMap) {
            const [s, u] = k.split(',');
            let foundU2: string | null = null;
            for (const u2 of edgesByU.keys()) {
              if (this.temporalMap.get(`${nxt},${u2}`) === s) {
                foundU2 = u2;
                break;
              }
            }
            if (foundU2 !== null) {
              rev++;
              if (s !== nxt) {
                const pairKey = u <= foundU2 ? `${u}↔${foundU2}` : `${foundU2}↔${u}`;
                pairHits.set(pairKey, (pairHits.get(pairKey) ?? 0) + 1);
              }
            }
          }
          const topPairs = Array.from(pairHits.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([pk]) => pk)
            .join(', ');
          axioms.push(this.makeAxiom(revSchema, rev, false, false, topPairs || undefined));
        }
      }

      const togSchema = AXIOM_LIBRARY.find((a) => a.id === 'act_involutive_toggle');
      if (togSchema) {
        if (!deltaReady) {
          axioms.push(this.makeAxiom(togSchema, 0, false, false));
        } else {
          const toggles: string[] = [];
          let totalOk = 0;
          let strongFound = false;
          for (const [u, edges] of edgesByU) {
            let moved = 0;
            let invOk = 0;
            let invBad = 0;
            for (const [s, s1] of edges) {
              if (s !== s1) moved++;
              const s2 = this.temporalMap.get(`${s1},${u}`);
              if (s2 !== undefined) {
                if (s2 === s) invOk++;
                else invBad++;
              }
            }
            if (moved >= 1 && invBad === 0 && invOk >= 2) {
              toggles.push(u);
              totalOk += invOk;
              if (moved >= 2 && invOk >= 4) strongFound = true;
            }
          }
          axioms.push(
            this.makeAxiom(
              togSchema,
              totalOk,
              false,
              strongFound,
              toggles.length > 0 ? `u ∈ {${toggles.sort().join(', ')}}` : undefined
            )
          );
        }
      }

      const ncSchema = AXIOM_LIBRARY.find((a) => a.id === 'act_noncomm_gate');
      const commSchema = AXIOM_LIBRARY.find((a) => a.id === 'act_global_comm');
      let ncWitness: string | undefined;
      let commHits = 0;
      if (deltaReady) {
        const uList = Array.from(edgesByU.keys()).sort();
        for (const s of statesSet) {
          for (let i = 0; i < uList.length; i++) {
            for (let j = i + 1; j < uList.length; j++) {
              const u1 = uList[i];
              const u2 = uList[j];
              const s1 = this.temporalMap.get(`${s},${u1}`);
              const s2 = this.temporalMap.get(`${s},${u2}`);
              if (!s1 || !s2) continue;
              const s12 = this.temporalMap.get(`${s1},${u2}`);
              const s21 = this.temporalMap.get(`${s2},${u1}`);
              if (s12 && s21) {
                if (s12 !== s21 && !ncWitness) {
                  ncWitness = `δ(δ(${s},${u1}),${u2})=${s12}≠${s21}`;
                } else if (s12 === s21) {
                  commHits++;
                }
              }
            }
          }
        }
      }
      if (ncSchema) {
        axioms.push(
          this.makeAxiom(
            ncSchema,
            ncWitness ? CONFIRM_TRIALS_TARGET : 0,
            false,
            Boolean(ncWitness),
            ncWitness
          )
        );
      }
      if (commSchema) {
        axioms.push(
          this.makeAxiom(
            commSchema,
            deltaReady && !ncWitness ? commHits : 0,
            false,
            false,
            ncWitness
          )
        );
      }
    }

    // Automatic RCF escalation when combinatorial laws fail on a continuous optical world
    const combConfirmed = axioms.some(
      (a) =>
        a.status === 'confirmed_practice' &&
        ['u_involution', 'u_order4', 'u_idempotent', 'b_assoc', 'b_comm'].includes(a.schema.id)
    );
    if (this.opticalPairs.length >= 6 && !combConfirmed) {
      this.codec.setOpticsActive(true);
      this.opticsDepth = 2;
      const rcf = synthesizeRCF(this.opticalPairs);
      if (rcf.axioms.length > 0) {
        for (const sym of ['+', '·', '<']) {
          if (!signature.includes(sym)) signature.push(sym);
        }
        for (const sym of rcf.extraSignatureSymbols) {
          if (!signature.includes(sym)) signature.push(sym);
        }
        if (rcf.discoveredFocus) {
          this.discoveredFocus = rcf.discoveredFocus;
          if (!signature.includes('c_focus')) signature.push('c_focus');
          discoveries.push(
            `c_focus = (${rcf.discoveredFocus.x.toFixed(2)}, ${rcf.discoveredFocus.y.toFixed(2)}) ∈ dcl`
          );
        }
        axioms.push(...rcf.axioms);
        if (rcf.hasConfirmedLaw) {
          verdictBanner = {
            status: 'law_found',
            textRu: 'Открыт аналитический закон в иерархии Σ_comb ⊂ Σ_lin ⊂ Σ_RCF (проверен на новых точках out-of-sample).',
            textEn: 'Discovered an analytic law in Σ_comb ⊂ Σ_lin ⊂ Σ_RCF (verified out-of-sample).',
          };
        } else if (this.opticalPairs.length >= 14 && rcf.allRefuted) {
          verdictBanner = {
            status: 'no_tame_law',
            textRu: 'В иерархии ручных теорий (Σ_comb ⊂ Σ_lin ⊂ Σ_RCF) инвариантов не обнаружено — случайный или неручной поток.',
            textEn: 'No invariant found in the tame hierarchy (Σ_comb ⊂ Σ_lin ⊂ Σ_RCF) — random or non-tame stream.',
          };
        } else {
          verdictBanner = {
            status: 'searching',
            textRu: 'Проверка линейных и RCF-гипотез на новых точках…',
            textEn: 'Validating linear and RCF hypotheses on unseen points…',
          };
        }
      }
    }

    // Lean 4 cross-tier deductive closure (eliminates redundant consequences & impossibilities)
    const closure = applyDeductiveClosure(axioms, {
      domainNonEmpty: objs.length > 0,
      c0Sym: this.c0Sym,
      c1Sym: this.c1Sym,
    });
    if (closure.clearDiscoveredFocus) {
      this.discoveredFocus = undefined;
      const fIdx = signature.indexOf('c_focus');
      if (fIdx !== -1) signature.splice(fIdx, 1);
      for (let i = discoveries.length - 1; i >= 0; i--) {
        if (discoveries[i].includes('c_focus')) discoveries.splice(i, 1);
      }
    }

    const statusRank: Record<AxiomStatus, number> = {
      confirmed_practice: 0,
      testing: 1,
      waiting_data: 2,
      derived_lean: 3,
      impossible_lean: 4,
      refuted: 5,
    };
    axioms.sort((a, b) => {
      const sr = statusRank[a.status] - statusRank[b.status];
      if (sr !== 0) return sr;
      if (b.confidence !== a.confidence) return b.confidence - a.confidence;
      const aUniv = a.schema.formula.trim().startsWith('∀') ? 0 : 1;
      const bUniv = b.schema.formula.trim().startsWith('∀') ? 0 : 1;
      return aUniv - bUniv;
    });

    const hasUniversalConfirmed = axioms.some(
      (a) =>
        a.status === 'confirmed_practice' &&
        (a.schema.formula.trim().startsWith('∀') || a.schema.id === 'synth_rcf_equal_areas')
    );
    const anyActive = axioms.some(
      (a) => a.status === 'confirmed_practice' || a.status === 'testing'
    );
    const phase: TheoryPhase = hasUniversalConfirmed ? 'confirmed' : anyActive ? 'testing' : 'packing';

    return { axioms, phase, signature, discoveries, autLabel, verdictBanner };
  }

  private buildDiagramGraph(): { nodes: DiagramNode[]; edges: DiagramEdge[] } {
    const objs = Array.from(this.domainAll);
    const deg = new Map<string, number>();
    const edges: DiagramEdge[] = [];

    const pushEdge = (from: string, to: string, op: string, label: string) => {
      if (edges.length >= 160) return;
      deg.set(from, (deg.get(from) ?? 0) + 1);
      deg.set(to, (deg.get(to) ?? 0) + 1);
      edges.push({
        from,
        to,
        op,
        label,
        isRecent: `${from}->${to}` === this.recentEdgeKey,
      });
    };

    for (const [a, b] of this.unaryMap) pushEdge(a, b, 'f', 'f');
    for (const [k, d] of this.ternaryMap) {
      const [a, b, c] = k.split(',');
      pushEdge(a, d, 'H', `H(${b},${c})`);
    }
    for (const [a, b, z] of this.mixedRelTriples) {
      pushEdge(a, z, 'R', `R(${b})`);
    }
    for (const [k, z] of this.bin0) {
      const [a, b] = k.split(',');
      pushEdge(a, z, '⊕', `⊕${b}`);
    }
    for (const [k, z] of this.bin1) {
      const [a, b] = k.split(',');
      const opTag = this.inferredMode === 'two_binary' ? '⊗' : '⊕';
      pushEdge(a, z, opTag, `${opTag}${b}`);
    }
    const opLabel = this.hasDelta() ? 'δ' : 'R_T';
    for (const [k, nxt] of this.temporalMap) {
      const [s, u] = k.split(',');
      pushEdge(s, nxt, opLabel, `u=${u}`);
    }

    const cx = 240;
    const cy = 140;
    const nodes: DiagramNode[] = objs.map((id, idx) => {
      const isC0 = id === this.c0Sym;
      const isC1 = id === this.c1Sym;
      let x = cx;
      let y = cy;
      if (isC0) {
        x = cx - 22;
        y = cy;
      } else if (isC1) {
        x = cx + 22;
        y = cy;
      } else {
        const ringCap = objs.length <= 16 ? Math.max(1, objs.length) : 24;
        const ring = Math.floor(idx / ringCap);
        const posInRing = idx % ringCap;
        const radius = 58 + ring * 38;
        const ang = (posInRing / ringCap) * Math.PI * 2 - Math.PI / 2 + ring * 0.25;
        x = cx + Math.cos(ang) * radius * 1.35;
        y = cy + Math.sin(ang) * radius * 0.9;
      }
      return {
        id,
        label: isC0 ? `c₀(${id})` : isC1 ? `c₁(${id})` : id,
        isConst: isC0 ? 'c0' : isC1 ? 'c1' : undefined,
        x,
        y,
        degree: deg.get(id) ?? 0,
        isRecent: this.recentNodes.has(id),
      };
    });

    return { nodes, edges };
  }

  private buildCommandRegistry(axioms: TheoryAxiomState[]): CommandDocEntry[] {
    const K = this.cartridge.actionCount;
    const isConfirmed = (id: string) => axioms.find((a) => a.schema.id === id)?.status === 'confirmed_practice';

    if (K === 2) {
      const st0 = this.cmdStats.get(0);
      const st1 = this.cmdStats.get(1);

      const rec0PartsRu: string[] = [];
      const rec0PartsEn: string[] = [];
      if (this.inferredMode === 'unary_only' || this.inferredMode === 'unary_and_binary') {
        if (isConfirmed('u_cycle3')) {
          rec0PartsRu.push('унарная, 3-цикл');
          rec0PartsEn.push('unary, 3-cycle');
        } else if (isConfirmed('u_involution')) {
          rec0PartsRu.push('инволюция');
          rec0PartsEn.push('involution');
        } else {
          rec0PartsRu.push('унарный переход f');
          rec0PartsEn.push('unary transition f');
        }
      } else {
        if (isConfirmed('b_comm')) {
          rec0PartsRu.push('коммутативная оп.');
          rec0PartsEn.push('commutative op.');
        }
        if (this.c0Sym) {
          rec0PartsRu.push(`нейтр. ${this.c0Sym}`);
          rec0PartsEn.push(`neutral ${this.c0Sym}`);
        }
      }
      const rec0Ru = !st0 || st0.uses === 0 ? '???' : rec0PartsRu.join(', ') || st0.lastFact;
      const rec0En = !st0 || st0.uses === 0 ? '???' : rec0PartsEn.join(', ') || st0.lastFact;

      const rec1PartsRu: string[] = [];
      const rec1PartsEn: string[] = [];
      if (this.inferredMode === 'unary_and_binary') {
        if (isConfirmed('ub_piecewise_parity')) {
          rec1PartsRu.push('раскрывает закон f');
          rec1PartsEn.push('unlocks law of f');
        } else if (isConfirmed('b_comm')) {
          rec1PartsRu.push('коммутативное F₂');
          rec1PartsEn.push('commutative F₂');
        }
        if (this.c1Sym) {
          rec1PartsRu.push(`атом ${this.c1Sym}`);
          rec1PartsEn.push(`atom ${this.c1Sym}`);
        }
      } else {
        if (isConfirmed('t_zero_div')) {
          rec1PartsRu.push('делители нуля');
          rec1PartsEn.push('zero divisors');
        } else if (isConfirmed('t_unit_inv')) {
          rec1PartsRu.push('обратимая оп.');
          rec1PartsEn.push('invertible op.');
        }
        if (this.c1Sym) {
          rec1PartsRu.push(`нейтр. ${this.c1Sym}`);
          rec1PartsEn.push(`neutral ${this.c1Sym}`);
        }
      }
      const rec1Ru = !st1 || st1.uses === 0 ? '???' : rec1PartsRu.join(', ') || st1.lastFact;
      const rec1En = !st1 || st1.uses === 0 ? '???' : rec1PartsEn.join(', ') || st1.lastFact;

      return [
        {
          id: 0,
          codeBits: '0',
          uses: st0?.uses ?? 0,
          reconstructedRu: rec0Ru,
          reconstructedEn: rec0En,
          trueLabelRu: this.cartridge.getActionLabel(0, 'ru'),
          trueLabelEn: this.cartridge.getActionLabel(0, 'en'),
          isLastUsed: this.lastCmdId === 0,
        },
        {
          id: 1,
          codeBits: '1',
          uses: st1?.uses ?? 0,
          reconstructedRu: rec1Ru,
          reconstructedEn: rec1En,
          trueLabelRu: this.cartridge.getActionLabel(1, 'ru'),
          trueLabelEn: this.cartridge.getActionLabel(1, 'en'),
          isLastUsed: this.lastCmdId === 1,
        },
      ];
    }

    const shown = Math.min(6, K);
    const bitWidth = K <= 8 ? 3 : 4;
    return Array.from({ length: shown }, (_, id) => {
      const st = this.cmdStats.get(id);
      let recRu = '???';
      let recEn = '???';
      if (st && st.uses > 0) {
        if (this.inferredMode === 'temporal_action') {
          const codeBits = id.toString(2).padStart(bitWidth, '0');
          let moved = 0;
          let invOk = 0;
          let invBad = 0;
          const partnerHits = new Map<string, number>();
          for (const [k, s1] of this.temporalMap) {
            const [s, u] = k.split(',');
            if (u !== codeBits) continue;
            if (s !== s1) moved++;
            const s2 = this.temporalMap.get(`${s1},${codeBits}`);
            if (s2 !== undefined) {
              if (s2 === s) invOk++;
              else invBad++;
            }
            if (s !== s1) {
              for (const [k2, back] of this.temporalMap) {
                const [from2, u2] = k2.split(',');
                if (from2 === s1 && u2 !== codeBits && back === s) {
                  partnerHits.set(u2, (partnerHits.get(u2) ?? 0) + 1);
                }
              }
            }
          }
          const bestPartner = Array.from(partnerHits.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
          if (moved >= 1 && invBad === 0 && invOk >= 2) {
            recRu = 'инволюция δ²=id';
            recEn = 'involution δ²=id';
          } else if (bestPartner !== undefined) {
            const pid = parseInt(bestPartner, 2);
            recRu = `обратим с CMD_${pid}`;
            recEn = `inverse of CMD_${pid}`;
          } else if (moved === 0) {
            recRu = 'локальный / упор';
            recEn = 'local / blocked';
          } else {
            recRu = `переход δ(s,${codeBits})`;
            recEn = `transition δ(s,${codeBits})`;
          }
        } else {
          if (st.fixed > 0) {
            recRu = 'неподвижная точка f(x)=x';
            recEn = 'fixed point f(x)=x';
          } else if (isConfirmed('u_involution')) {
            recRu = 'инволюция f(f(x))=x';
            recEn = 'involution f(f(x))=x';
          } else if (isConfirmed('u_order4')) {
            recRu = 'цикл порядка 4 f⁴(x)=x';
            recEn = '4-cycle f⁴(x)=x';
          } else {
            recRu = st.lastFact;
            recEn = st.lastFact;
          }
        }
      }
      return {
        id,
        codeBits: id.toString(2).padStart(bitWidth, '0'),
        uses: st?.uses ?? 0,
        reconstructedRu: recRu,
        reconstructedEn: recEn,
        trueLabelRu: this.cartridge.getActionLabel(id, 'ru'),
        trueLabelEn: this.cartridge.getActionLabel(id, 'en'),
        isLastUsed: this.lastCmdId === id,
      };
    });
  }

  public exportLean4(): string {
    return generateCompilableLean4(this.getSnapshot(), this.c0Sym, this.c1Sym);
  }

  public getDiscoveredFocus(): { x: number; y: number } | undefined {
    return this.discoveredFocus;
  }

  public getSnapshot(): UniversalSnapshot {
    const pca = this.codec.getSnapshot();
    const { axioms, phase, signature, discoveries, autLabel, verdictBanner } = this.evaluateSingleTheory();
    const { nodes, edges } = this.buildDiagramGraph();
    const dropped = Array.from(this.droppedNoiseBits)
      .sort((a, b) => a - b)
      .map((b) => `bit#${b}`);

    return {
      tick: this.tick,
      cartridgeId: this.cartridge.id,
      pca,
      lastRawBits: this.rawFrames.length > 0 ? [...this.rawFrames[this.rawFrames.length - 1].bits] : [],
      lastPacket: this.lastPacket,
      sensorLog: this.sensorLog,
      primaryPairs: this.primaryPairs,
      diagramNodes: nodes,
      diagramEdges: edges,
      diagramAtoms: this.diagramAtoms,
      phase,
      factsCollected: this.getFactCount(),
      factsRequiredForPacking: FACTS_REQUIRED_FOR_PACKING,
      confirmTarget: CONFIRM_TRIALS_TARGET,
      signature,
      signatureHistory: this.signatureHistory,
      droppedFeatures: dropped,
      autLabel,
      dclElements: [this.c0Sym, this.c1Sym].filter((v): v is string => v !== null),
      discoveries,
      axioms,
      leanPrunedCount: axioms.filter(
        (a) => a.status === 'derived_lean' || a.status === 'impossible_lean'
      ).length,
      commandRegistry: this.buildCommandRegistry(axioms),
      narrative: this.narrative,
      opticsDepth: this.opticsDepth,
      totalSymbols: this.domainAll.size,
      isPassive: Boolean(this.cartridge.isPassive),
      discoveryMode: this.discoveryMode,
      detectorGrid: this.cartridge.isPassive
        ? {
            size: Math.max(1, Math.round(Math.sqrt(this.cartridge.rawDim))),
            frame: [...this.passiveLastFrame],
            centroid: [...this.passiveLastCentroid] as [number, number],
          }
        : undefined,
      recognizedTheory: matchKnownTheory(axioms, signature),
      verdictBanner,
    };
  }
}
