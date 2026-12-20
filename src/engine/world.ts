import { GodsEyeInfo, MotorVector, ReceptorFrame, WorldConfig, WorldType } from './types';

export const RAW_DIM = 24;
export const MOTOR_DIM = 8; // [kind, op, ...3 dims for slot0, ...3 dims for slot1]
export const ACTUATOR_SUBDIM = 3;

export class SeededRNG {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  nextGaussian(): number {
    let u = 0;
    let v = 0;
    while (u === 0) u = this.next();
    while (v === 0) v = this.next();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  nextInt(min: number, maxInclusive: number): number {
    return Math.floor(this.next() * (maxInclusive - min + 1)) + min;
  }

  pick<T>(arr: T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

export interface Rational {
  num: number;
  den: number;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function makeRational(num: number, den = 1): Rational {
  if (den === 0) throw new Error('Division by zero');
  if (num === 0) return { num: 0, den: 1 };
  const sign = den < 0 ? -1 : 1;
  const g = gcd(num, den);
  return { num: (sign * num) / g, den: Math.abs(den) / g };
}

export function rationalKey(r: Rational): string {
  return r.den === 1 ? `${r.num}` : `${r.num}/${r.den}`;
}

export function addR(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den + b.num * a.den, a.den * b.den);
}

export function mulR(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.num, a.den * b.den);
}

export function eqR(a: Rational, b: Rational): boolean {
  return a.num === b.num && a.den === b.den;
}

export class HiddenWorld {
  private config: WorldConfig;
  private rng: SeededRNG;
  private prototypes: Map<string, Float32Array> = new Map();
  private elements: Map<string, Rational> = new Map();
  private coreKeys: string[] = [];
  private actuatorProj: Float32Array; // RAW_DIM x ACTUATOR_SUBDIM
  private mismatchVector: Float32Array;
  private tickCount = 0;

  constructor(config: WorldConfig) {
    this.config = { ...config };
    this.rng = new SeededRNG(config.seed);
    this.actuatorProj = new Float32Array(RAW_DIM * ACTUATOR_SUBDIM);
    for (let i = 0; i < this.actuatorProj.length; i++) {
      this.actuatorProj[i] = this.rng.nextGaussian() * 0.6;
    }
    this.mismatchVector = this.generatePrototype();
    this.initCarrier(config.worldType);
  }

  private generatePrototype(): Float32Array {
    const v = new Float32Array(RAW_DIM);
    let norm = 0;
    for (let i = 0; i < RAW_DIM; i++) {
      v[i] = this.rng.nextGaussian();
      norm += v[i] * v[i];
    }
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < RAW_DIM; i++) {
      v[i] /= norm;
    }
    return v;
  }

  private ensureElement(r: Rational): string {
    const key = rationalKey(r);
    if (!this.elements.has(key)) {
      this.elements.set(key, r);
      this.prototypes.set(key, this.generatePrototype());
    }
    return key;
  }

  private initCarrier(worldType: WorldType): void {
    this.elements.clear();
    this.prototypes.clear();
    this.coreKeys = [];

    // Core small window so passive frames quickly cover algebraic structure
    const ints = [-3, -2, -1, 0, 1, 2, 3, 4];
    for (const n of ints) {
      const k = this.ensureElement(makeRational(n, 1));
      this.coreKeys.push(k);
    }

    // Extended integer window [-12 .. 12]
    for (let n = -12; n <= 12; n++) {
      this.ensureElement(makeRational(n, 1));
    }

    if (worldType === 'Q') {
      const fracs: [number, number][] = [
        [1, 2],
        [-1, 2],
        [3, 2],
        [-3, 2],
        [1, 3],
        [-1, 3],
        [2, 3],
        [1, 4],
        [3, 4],
      ];
      for (const [n, d] of fracs) {
        this.ensureElement(makeRational(n, d));
      }
    }
  }

  public updateConfig(partial: Partial<WorldConfig>): void {
    const prevType = this.config.worldType;
    this.config = { ...this.config, ...partial };
    if (partial.worldType && partial.worldType !== prevType) {
      // Preserve existing integer prototypes so ongoing simulation can bifurcate cleanly!
      if (partial.worldType === 'Q') {
        const fracs: [number, number][] = [
          [1, 2],
          [-1, 2],
          [3, 2],
          [-3, 2],
          [1, 3],
          [-1, 3],
          [2, 3],
          [1, 4],
          [3, 4],
        ];
        for (const [n, d] of fracs) {
          this.ensureElement(makeRational(n, d));
        }
      }
    }
  }

  public getConfig(): WorldConfig {
    return { ...this.config };
  }

  private addNoise(proto: Float32Array): Float32Array {
    const out = new Float32Array(RAW_DIM);
    const s = this.config.sigma;
    for (let i = 0; i < RAW_DIM; i++) {
      out[i] = proto[i] + (s > 0 ? this.rng.nextGaussian() * s : 0);
    }
    return out;
  }

  private decodeActuatorSlot(subVec: Float32Array): Rational {
    // Project 4-dim motor subvector into RAW_DIM and find nearest prototype among core/elements
    const target = new Float32Array(RAW_DIM);
    for (let i = 0; i < RAW_DIM; i++) {
      let sum = 0;
      for (let j = 0; j < ACTUATOR_SUBDIM; j++) {
        sum += this.actuatorProj[i * ACTUATOR_SUBDIM + j] * subVec[j];
      }
      target[i] = sum;
    }

    let bestKey = '0';
    let bestSim = -Infinity;
    for (const key of this.coreKeys) {
      const p = this.prototypes.get(key)!;
      let dot = 0;
      for (let i = 0; i < RAW_DIM; i++) {
        dot += target[i] * p[i];
      }
      if (dot > bestSim) {
        bestSim = dot;
        bestKey = key;
      }
    }
    return this.elements.get(bestKey)!;
  }

  /**
   * Generates a passive observation frame from the hidden structure.
   */
  public stepPassive(): ReceptorFrame {
    this.tickCount++;
    // Pick from core keys so the agent sees overlapping facts on a finite core
    const xKey = this.rng.pick(this.coreKeys);
    const yKey = this.rng.pick(this.coreKeys);
    const x = this.elements.get(xKey)!;
    const y = this.elements.get(yKey)!;

    // Choose operation
    const useMul = this.rng.next() < 0.45;
    const op: '+' | '*' = useMul ? '*' : '+';
    const z = useMul ? mulR(x, y) : addR(x, y);
    const zKey = this.ensureElement(z);

    const channelFlag = this.config.receptorMode === 'separate' ? (useMul ? 1 : 0) : 0;
    const noiseColor = this.config.noiseFeature ? (this.rng.next() < 0.5 ? 0 : 1) : null;

    const godsEye: GodsEyeInfo = {
      x: xKey,
      y: yKey,
      z: zKey,
      op,
      noiseColor: noiseColor ?? undefined,
    };

    return {
      tick: this.tickCount,
      slots: [
        this.addNoise(this.prototypes.get(xKey)!),
        this.addNoise(this.prototypes.get(yKey)!),
        this.addNoise(this.prototypes.get(zKey)!),
      ],
      channelFlag,
      noiseColor,
      isMismatch: false,
      isActiveResponse: false,
      godsEye,
    };
  }

  /**
   * Executes an active motor command u_t and returns the resulting receptor frame w_{t+1}.
   */
  public stepActive(motor: MotorVector): ReceptorFrame {
    this.tickCount++;
    const vec = motor.vec;
    const isSolveDouble = vec[0] >= 0.5;
    const useMul = vec[1] >= 0.5;

    const slot0Sub = vec.subarray(2, 2 + ACTUATOR_SUBDIM);
    const slot1Sub = vec.subarray(2 + ACTUATOR_SUBDIM, 2 + 2 * ACTUATOR_SUBDIM);

    const x = this.decodeActuatorSlot(slot0Sub);
    const xKey = rationalKey(x);
    const noiseColor = this.config.noiseFeature ? (this.rng.next() < 0.5 ? 0 : 1) : null;

    if (isSolveDouble) {
      // Solve y + y = x (i.e. y = x / 2)
      const halfNum = x.num;
      const halfDen = x.den * 2;
      const half = makeRational(halfNum, halfDen);
      const existsInWorld = this.config.worldType === 'Q' || half.den === 1;

      if (!existsInWorld) {
        // Return mismatch frame outside target subspace
        return {
          tick: this.tickCount,
          slots: [
            this.addNoise(this.mismatchVector),
            this.addNoise(this.mismatchVector),
            this.addNoise(this.prototypes.get(xKey)!),
          ],
          channelFlag: 0,
          noiseColor,
          isMismatch: true,
          isActiveResponse: true,
          godsEye: {
            x: '?',
            y: '?',
            z: xKey,
            op: 'mismatch',
            noiseColor: noiseColor ?? undefined,
          },
        };
      }

      const yKey = this.ensureElement(half);
      if (!this.coreKeys.includes(yKey)) {
        this.coreKeys.push(yKey);
      }
      return {
        tick: this.tickCount,
        slots: [
          this.addNoise(this.prototypes.get(yKey)!),
          this.addNoise(this.prototypes.get(yKey)!),
          this.addNoise(this.prototypes.get(xKey)!),
        ],
        channelFlag: 0,
        noiseColor,
        isMismatch: false,
        isActiveResponse: true,
        godsEye: {
          x: yKey,
          y: yKey,
          z: xKey,
          op: '+',
          noiseColor: noiseColor ?? undefined,
        },
      };
    }

    // Composition query: (x, y) -> z = x op y
    const y = this.decodeActuatorSlot(slot1Sub);
    const yKey = rationalKey(y);
    const op: '+' | '*' = useMul ? '*' : '+';
    const z = useMul ? mulR(x, y) : addR(x, y);
    const zKey = this.ensureElement(z);
    const channelFlag = this.config.receptorMode === 'separate' ? (useMul ? 1 : 0) : 0;

    return {
      tick: this.tickCount,
      slots: [
        this.addNoise(this.prototypes.get(xKey)!),
        this.addNoise(this.prototypes.get(yKey)!),
        this.addNoise(this.prototypes.get(zKey)!),
      ],
      channelFlag,
      noiseColor,
      isMismatch: false,
      isActiveResponse: true,
      godsEye: {
        x: xKey,
        y: yKey,
        z: zKey,
        op,
        noiseColor: noiseColor ?? undefined,
      },
    };
  }

  /**
   * Helper for tests / motor babbling target lookup: returns the latent-compatible
   * prototype key count. Never exposed to CNS or Demiurge.
   */
  public getCoreSize(): number {
    return this.coreKeys.length;
  }
}
