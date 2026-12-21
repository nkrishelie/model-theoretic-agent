import {
  AlgebraVisualNode,
  AlgebraVisualState,
  CartridgeId,
  CartridgeStepResult,
  CartridgeVisualState,
  CollatzLawOption,
  KeplerPresetOption,
  PlaneLawOption,
  PlaneVisualState,
  ProjectivePointNode,
  ProjectiveVisualState,
  TetrahedronVisualState,
  WorldCartridge,
  ZQWorldOption,
} from './types';
import { SeededRNG } from '../world';

export type UniversalCartridge = WorldCartridge;

function writeBinary(target: Float32Array, start: number, width: number, val: number): void {
  for (let b = 0; b < width; b++) {
    target[start + b] = (val >> (width - 1 - b)) & 1;
  }
}

function toBits(val: number, width: number): string {
  let s = '';
  for (let b = width - 1; b >= 0; b--) {
    s += ((val >> b) & 1).toString();
  }
  return s;
}

// ---------- Cartridge 1: Complex Projective Line CP^1 (Harmonic Cross-Ratio & Klein V_4) ----------
interface GaussRat {
  inf: boolean;
  reNum: number;
  reDen: number;
  imNum: number;
  imDen: number;
  label: string;
  reFloat: number;
  imFloat: number;
}

function gcdInt(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0 ? 1 : x;
}

function normFrac(n: number, d: number): [number, number] {
  if (n === 0) return [0, 1];
  const sign = d < 0 ? -1 : 1;
  const g = gcdInt(n, d);
  return [(sign * n) / g, (sign * d) / g];
}

function addFrac(n1: number, d1: number, n2: number, d2: number): [number, number] {
  return normFrac(n1 * d2 + n2 * d1, d1 * d2);
}

function subFrac(n1: number, d1: number, n2: number, d2: number): [number, number] {
  return normFrac(n1 * d2 - n2 * d1, d1 * d2);
}

function mulFrac(n1: number, d1: number, n2: number, d2: number): [number, number] {
  return normFrac(n1 * n2, d1 * d2);
}

function divFrac(n1: number, d1: number, n2: number, d2: number): [number, number] {
  return normFrac(n1 * d2, d1 * n2);
}

function makeCP1Point(reN: number, reD: number, imN: number, imD: number, label: string, inf = false): GaussRat {
  if (inf) {
    return { inf: true, reNum: 0, reDen: 1, imNum: 0, imDen: 1, label, reFloat: 0, imFloat: 0 };
  }
  const [rn, rd] = normFrac(reN, reD);
  const [in_, id_] = normFrac(imN, imD);
  return {
    inf: false,
    reNum: rn,
    reDen: rd,
    imNum: in_,
    imDen: id_,
    label,
    reFloat: rn / rd,
    imFloat: in_ / id_,
  };
}

function eqCP1(a: GaussRat, b: GaussRat): boolean {
  if (a.inf || b.inf) return a.inf && b.inf;
  return a.reNum === b.reNum && a.reDen === b.reDen && a.imNum === b.imNum && a.imDen === b.imDen;
}

function addCP1(a: GaussRat, b: GaussRat): GaussRat {
  const [rn, rd] = addFrac(a.reNum, a.reDen, b.reNum, b.reDen);
  const [in_, id_] = addFrac(a.imNum, a.imDen, b.imNum, b.imDen);
  return makeCP1Point(rn, rd, in_, id_, '');
}

function subCP1(a: GaussRat, b: GaussRat): GaussRat {
  const [rn, rd] = subFrac(a.reNum, a.reDen, b.reNum, b.reDen);
  const [in_, id_] = subFrac(a.imNum, a.imDen, b.imNum, b.imDen);
  return makeCP1Point(rn, rd, in_, id_, '');
}

function mulCP1(a: GaussRat, b: GaussRat): GaussRat {
  const [p1n, p1d] = mulFrac(a.reNum, a.reDen, b.reNum, b.reDen);
  const [p2n, p2d] = mulFrac(a.imNum, a.imDen, b.imNum, b.imDen);
  const [rn, rd] = subFrac(p1n, p1d, p2n, p2d);
  const [q1n, q1d] = mulFrac(a.reNum, a.reDen, b.imNum, b.imDen);
  const [q2n, q2d] = mulFrac(a.imNum, a.imDen, b.reNum, b.reDen);
  const [in_, id_] = addFrac(q1n, q1d, q2n, q2d);
  return makeCP1Point(rn, rd, in_, id_, '');
}

function divCP1(a: GaussRat, b: GaussRat): GaussRat {
  const [r2n, r2d] = mulFrac(b.reNum, b.reDen, b.reNum, b.reDen);
  const [i2n, i2d] = mulFrac(b.imNum, b.imDen, b.imNum, b.imDen);
  const [dn, dd] = addFrac(r2n, r2d, i2n, i2d);
  if (dn === 0) return makeCP1Point(0, 1, 0, 1, '∞', true);
  const conjB = makeCP1Point(b.reNum, b.reDen, -b.imNum, b.imDen, '');
  const num = mulCP1(a, conjB);
  const [rn, rd] = divFrac(num.reNum, num.reDen, dn, dd);
  const [in_, id_] = divFrac(num.imNum, num.imDen, dn, dd);
  return makeCP1Point(rn, rd, in_, id_, '');
}

/**
 * Exact harmonic fourth point d = H(a, b, c) on CP^1 defined by cross-ratio (a, b; c, d) = -1.
 */
function harmonicFourthCP1(a: GaussRat, b: GaussRat, c: GaussRat): GaussRat {
  const two = makeCP1Point(2, 1, 0, 1, '2');
  if (a.inf) return subCP1(mulCP1(two, b), c);
  if (b.inf) return subCP1(mulCP1(two, a), c);
  if (c.inf) return divCP1(addCP1(a, b), two);
  const num = subCP1(mulCP1(two, mulCP1(a, b)), mulCP1(c, addCP1(a, b)));
  const den = subCP1(addCP1(a, b), mulCP1(two, c));
  if (!den.inf && den.reNum === 0 && den.imNum === 0) {
    return makeCP1Point(0, 1, 0, 1, '∞', true);
  }
  return divCP1(num, den);
}

export class ProjectiveCP1Cartridge implements UniversalCartridge {
  readonly id: CartridgeId = 'projective_cp1';
  readonly rawDim = 17; // 4 equal 4-bit point slots (a, b, c, d=H(a,b,c)) + 1 trailing noise bit
  readonly actionCount = 1;
  readonly titleRu = 'Проективная ℂℙ¹';
  readonly titleEn = 'Projective ℂℙ¹';
  readonly subtitleRu = 'Гармоническая четверка точек (a,b;c,d) = −1 на ℂℙ¹ и четверная группа Клейна V₄ (17 бит).';
  readonly subtitleEn = 'Harmonic quadruple (a,b;c,d) = −1 on ℂℙ¹ and Klein four-group V₄ (17 bits).';

  private readonly pts: GaussRat[];
  private readonly perm: number[] = [11, 3, 14, 6, 1, 9, 15, 4, 12, 0, 7, 13, 2, 10, 5, 8];
  private readonly schedule: { quad: [number, number, number, number]; noise: number }[];
  private tick = 0;
  private lastQuad: [number, number, number, number] = [0, 1, 2, 3];
  private lastNoise = 0;

  constructor() {
    this.pts = [
      makeCP1Point(0, 1, 0, 1, '∞', true),
      makeCP1Point(0, 1, 0, 1, '0'),
      makeCP1Point(1, 1, 0, 1, '1'),
      makeCP1Point(-1, 1, 0, 1, '-1'),
      makeCP1Point(0, 1, 1, 1, 'i'),
      makeCP1Point(0, 1, -1, 1, '-i'),
      makeCP1Point(1, 1, 1, 1, '1+i'),
      makeCP1Point(-1, 1, -1, 1, '-1-i'),
      makeCP1Point(1, 1, -1, 1, '1-i'),
      makeCP1Point(-1, 1, 1, 1, '-1+i'),
      makeCP1Point(2, 1, 0, 1, '2'),
      makeCP1Point(-2, 1, 0, 1, '-2'),
      makeCP1Point(1, 2, 0, 1, '1/2'),
      makeCP1Point(-1, 2, 0, 1, '-1/2'),
      makeCP1Point(0, 1, 2, 1, '2i'),
      makeCP1Point(0, 1, -2, 1, '-2i'),
    ];

    const allQuads: [number, number, number, number][] = [];
    const orbitSeen = new Set<string>();
    const orbitQuadList: [number, number, number, number][] = [];

    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 16; j++) {
        if (j === i) continue;
        for (let m = 0; m < 16; m++) {
          if (m === i || m === j) continue;
          const dPt = harmonicFourthCP1(this.pts[i], this.pts[j], this.pts[m]);
          const n = this.pts.findIndex((p) => eqCP1(p, dPt));
          if (n >= 0 && n !== i && n !== j && n !== m) {
            allQuads.push([i, j, m, n]);
            const p1 = i < j ? `${i}-${j}` : `${j}-${i}`;
            const p2 = m < n ? `${m}-${n}` : `${n}-${m}`;
            const orbKey = p1 < p2 ? `${p1}|${p2}` : `${p2}|${p1}`;
            if (!orbitSeen.has(orbKey)) {
              orbitSeen.add(orbKey);
              orbitQuadList.push([i, j, m, n]);
            }
          }
        }
      }
    }

    const sched: { quad: [number, number, number, number]; noise: number }[] = [];
    // 1. Warmup repeats with opposite polarization noise bit (0 vs 1) so blind Reduct drops bit#16
    for (let r = 0; r < 3 && r < orbitQuadList.length; r++) {
      sched.push({ quad: orbitQuadList[r], noise: 0 });
      sched.push({ quad: orbitQuadList[r], noise: 1 });
    }
    // 2. Harmonic pair-symmetry orbits (V_4 plus the λ = −1 swaps) + non-symmetric triples (a, c, b, d')
    const added = new Set<string>();
    const pushQ = (q: [number, number, number, number], idxSeed: number) => {
      const key = q.join(',');
      if (!added.has(key)) {
        added.add(key);
        sched.push({ quad: q, noise: idxSeed % 2 });
      }
    };
    let sIdx = 0;
    for (const [a, b, c, d] of orbitQuadList) {
      pushQ([a, b, c, d], sIdx++);
      pushQ([b, a, c, d], sIdx++);
      pushQ([a, b, d, c], sIdx++);
      pushQ([b, a, d, c], sIdx++);
      pushQ([c, d, a, b], sIdx++);
      pushQ([d, c, a, b], sIdx++);
      pushQ([c, d, b, a], sIdx++);
      pushQ([d, c, b, a], sIdx++);
    }
    for (const q of allQuads) pushQ(q, sIdx++);
    this.schedule = sched;
  }

  reset(): void {
    this.tick = 0;
    this.lastQuad = this.schedule[0]?.quad ?? [0, 1, 2, 3];
    this.lastNoise = 0;
  }

  step(_actionId: number): CartridgeStepResult {
    const item = this.schedule[this.tick % this.schedule.length];
    this.tick++;
    this.lastQuad = item.quad;
    this.lastNoise = item.noise;

    const [a, b, c, d] = item.quad;
    const ca = this.perm[a];
    const cb = this.perm[b];
    const cc = this.perm[c];
    const cd = this.perm[d];

    const raw = new Float32Array(this.rawDim);
    writeBinary(raw, 0, 4, ca);
    writeBinary(raw, 4, 4, cb);
    writeBinary(raw, 8, 4, cc);
    writeBinary(raw, 12, 4, cd);
    raw[16] = item.noise;

    return {
      tick: this.tick,
      rawField: raw,
      actionId: 0,
      motorBits: `${toBits(ca, 4)}${toBits(cb, 4)}${toBits(cc, 4)}`,
      godsEyeLabel: `(${this.pts[a].label}, ${this.pts[b].label}; ${this.pts[c].label}, ${this.pts[d].label}) = −1 [ℂℙ¹]`,
    };
  }

  getActionLabel(_actionId: number, lang: 'ru' | 'en'): string {
    return lang === 'ru' ? 'Гармонический запрос H(a,b,c)' : 'Harmonic query H(a,b,c)';
  }

  getTrueSummary(lang: 'ru' | 'en'): string {
    return lang === 'ru'
      ? 'Проективная прямая ℂℙ¹: гармоническое четверное отношение (a,b;c,d) = −1 (d = H(a,b,c)), инвариантное относительно группы Клейна V₄.'
      : 'Complex projective line ℂℙ¹: harmonic cross-ratio (a,b;c,d) = −1 (d = H(a,b,c)), invariant under Klein four-group V₄.';
  }

  getTrueDomainHint(): string {
    return 'ℂℙ¹ (16 точек)';
  }

  getVisualState(): ProjectiveVisualState {
    const cx = 172;
    const cy = 114;
    const scale = 38;
    const points: ProjectivePointNode[] = this.pts.map((p, idx) => {
      if (p.inf) {
        return {
          idx,
          label: '∞',
          re: 0,
          im: 0,
          isInf: true,
          sx: 320,
          sy: 32,
        };
      }
      return {
        idx,
        label: p.label,
        re: p.reFloat,
        im: p.imFloat,
        sx: cx + p.reFloat * scale,
        sy: cy - p.imFloat * scale,
      };
    });
    const [a, b, c, d] = this.lastQuad;
    const la = this.pts[a].label;
    const lb = this.pts[b].label;
    const lc = this.pts[c].label;
    const ld = this.pts[d].label;
    return {
      kind: 'projective',
      points,
      quad: this.lastQuad,
      noiseBit: this.lastNoise,
      v4OrbitLabels: [
        `(${la},${lb};${lc},${ld})`,
        `(${lb},${la};${ld},${lc})`,
        `(${lc},${ld};${la},${lb})`,
        `(${ld},${lc};${lb},${la})`,
      ],
    };
  }
}

// ---------- Cartridge 2: Continuous Euclidean Plane R^2 (5x5 binary CCD matrix -> 50 bits) ----------
function toCell5(v: number): number {
  return Math.max(0, Math.min(4, Math.floor(((v + 1) / 2) * 5)));
}

class PlaneCartridge implements UniversalCartridge {
  readonly id: CartridgeId = 'plane_inv';
  readonly rawDim = 50;
  readonly actionCount = 12;
  readonly titleRu = 'Плоскость ℝ²';
  readonly titleEn = 'Plane ℝ²';
  readonly subtitleRu = 'Непрерывная геометрия ℝ² → ПЗС-матрица 5×5 (50 бит) → PCA 10 бит.';
  readonly subtitleEn = 'Continuous geometry ℝ² → 5×5 binary CCD (50 bits) → PCA 10 bits.';

  private law: PlaneLawOption = 'central_inversion';
  private samplePts: [number, number][] = [
    [0, 0],
    [0.8, 0.4],
    [-0.8, -0.4],
    [-0.4, 0.8],
    [0.4, -0.8],
    [-0.8, 0.8],
    [0.8, -0.8],
    [0.8, 0.8],
    [-0.8, -0.8],
    [0.8, 0.0],
    [-0.8, 0.0],
    [0.0, 0.8],
  ];
  private tick = 0;
  private cursor = 0;
  private visual: PlaneVisualState = {
    kind: 'plane',
    law: 'central_inversion',
    input: { x: 0, y: 0 },
    output: { x: 0, y: 0 },
    history: [],
    ccdGrid: { size: 5, inCell: [2, 2], outCell: [2, 2] },
  };

  setSubOption(opt: string): void {
    this.law = opt as PlaneLawOption;
    this.visual = { ...this.visual, law: this.law };
  }

  getSubOption(): string {
    return this.law;
  }

  reset(): void {
    this.tick = 0;
    this.cursor = 0;
    this.visual = {
      kind: 'plane',
      law: this.law,
      input: { x: 0, y: 0 },
      output: { x: 0, y: 0 },
      history: [],
      ccdGrid: { size: 5, inCell: [2, 2], outCell: [2, 2] },
    };
  }

  private transform(x: number, y: number): [number, number] {
    switch (this.law) {
      case 'central_inversion':
        return [-x, -y];
      case 'rotation_90':
        return [-y, x];
      case 'mirror_axis':
        return [-x, y];
      case 'attractor_snap':
        return x < 0 ? [-0.8, 0] : [0.8, 0];
    }
  }

  private writeCCD5(x: number, y: number, out: Float32Array, offset: number): [number, number] {
    const col = toCell5(x);
    const row = toCell5(y);
    out[offset + row * 5 + col] = 1;
    return [col, row];
  }

  step(actionId: number): CartridgeStepResult {
    this.tick++;
    const idx = actionId >= 0 ? actionId % this.samplePts.length : this.cursor++ % this.samplePts.length;
    const [ix, iy] = this.samplePts[idx];
    const [ox, oy] = this.transform(ix, iy);

    const raw = new Float32Array(this.rawDim);
    const inCell = this.writeCCD5(ix, iy, raw, 0);
    const outCell = this.writeCCD5(ox, oy, raw, 25);

    const hist = [...this.visual.history.slice(-18), { ix, iy, ox, oy }];
    this.visual = {
      kind: 'plane',
      law: this.law,
      input: { x: ix, y: iy },
      output: { x: ox, y: oy },
      history: hist,
      ccdGrid: { size: 5, inCell, outCell },
    };

    return {
      tick: this.tick,
      rawField: raw,
      actionId: idx,
      motorBits: toBits(idx, 4),
      godsEyeLabel: `(${ix.toFixed(2)}, ${iy.toFixed(2)}) → (${ox.toFixed(2)}, ${oy.toFixed(2)})`,
    };
  }

  getActionLabel(actionId: number, lang: 'ru' | 'en'): string {
    return lang === 'ru' ? `Точка #${(actionId % this.samplePts.length) + 1}` : `Point #${(actionId % this.samplePts.length) + 1}`;
  }

  getTrueSummary(lang: 'ru' | 'en'): string {
    return lang === 'ru'
      ? `Плоскость ℝ² (${this.law}): ПЗС-матрица 5×5 (50 бит) → PCA 10 бит.`
      : `Plane ℝ² (${this.law}): 5×5 binary CCD (50 bits) → PCA 10 bits.`;
  }

  getTrueDomainHint(): string {
    return 'ℝ²';
  }

  getVisualState(): CartridgeVisualState {
    return this.visual;
  }
}

// ---------- Cartridge 3: Collatz / Piecewise Arithmetic (8-bit, 1..255, selectable law) ----------
class CollatzCartridge implements UniversalCartridge {
  readonly id: CartridgeId = 'collatz';
  readonly rawDim = 25; // 1 ch + 8b slot0 + 8b slot1 + 8b out (1..255)
  readonly actionCount = 2;
  readonly titleRu = 'Коллатц / 3n+1';
  readonly titleEn = 'Collatz / 3n+1';
  readonly subtitleRu = 'Слепой синтез термов в Σ₂={f, ⊕, c₁} для законов 3n+1, 5n+1, 2n+1.';
  readonly subtitleEn = 'Blind term synthesis in Σ₂={f, ⊕, c₁} for 3n+1, 5n+1, 2n+1 laws.';

  private law: CollatzLawOption = '3n+1';
  private rng = new SeededRNG(301);
  private trueToSym: number[] = [];
  private xs: number[] = [];
  private addPairs: [number, number][] = [];
  private tick = 0;
  private cursor0 = 0;
  private cursor1 = 0;
  private lastOp = 'f';
  private lastA = 1;
  private lastB = 1;
  private lastOut = 4;

  constructor() {
    this.rebuildData();
    this.reset();
  }

  private evalLaw(n: number): number {
    if (this.law === '5n+1') return n % 2 === 0 ? n / 2 : 5 * n + 1;
    if (this.law === '2n+1') return 2 * n + 1;
    return n % 2 === 0 ? n / 2 : 3 * n + 1;
  }

  setSubOption(opt: string): void {
    this.law = opt === '5n+1' ? '5n+1' : opt === '2n+1' ? '2n+1' : '3n+1';
    this.rebuildData();
    this.reset();
  }

  getSubOption(): string {
    return this.law;
  }

  private rebuildData(): void {
    this.xs = [];
    this.addPairs = [];

    const seenX = new Set<number>();
    const pushX = (n: number) => {
      if (n < 1 || n > 255 || seenX.has(n)) return;
      const out = this.evalLaw(n);
      if (out >= 1 && out <= 255) {
        seenX.add(n);
        this.xs.push(n);
      }
    };
    const seedOrbits = [
      1, 2, 4, 8, 16, 5, 10, 3, 6, 12, 24, 7, 22, 11, 34, 17, 52, 26, 13, 40, 20,
      9, 28, 14, 15, 46, 23, 70, 35, 106, 53, 160, 80, 18, 19, 58, 29, 88, 44, 21, 64, 32,
    ];
    for (const n of seedOrbits) pushX(n);
    for (let n = 1; n <= 84; n++) pushX(n);

    // Pure general addition table (contains NO hint of the hidden multiplier!)
    const seenP = new Set<string>();
    const pushPair = (a: number, b: number) => {
      if (a < 1 || b < 1 || a + b > 255) return;
      const key = `${a},${b}`;
      if (!seenP.has(key)) {
        seenP.add(key);
        this.addPairs.push([a, b]);
      }
    };
    // 1. Small square [1..4] x [1..4] (ensures unique c1 = 1 and >=15 associative triples)
    const small: [number, number][] = [
      [1, 1], [2, 1], [1, 2], [2, 2], [3, 1], [1, 3], [4, 1], [1, 4],
      [2, 3], [3, 2], [3, 3], [2, 4], [4, 2], [3, 4], [4, 3], [4, 4],
    ];
    for (const [a, b] of small) pushPair(a, b);
    // 2. Diagonals & successors
    for (let k = 5; k <= 12; k++) pushPair(k, k);
    for (let k = 3; k <= 12; k++) {
      pushPair(2 * k, 1);
      pushPair(1, 2 * k);
    }
    // 3. Repeated self-additions (2x, 3x, 4x, 5x) and +1 shifts for odd integers
    for (const odd of [3, 5, 7, 9, 11, 13]) {
      pushPair(odd, odd);
      pushPair(2 * odd, odd);
      pushPair(2 * odd, 2 * odd);
      pushPair(3 * odd, odd);
      pushPair(4 * odd, odd);
      pushPair(3 * odd, 1);
      pushPair(5 * odd, 1);
    }
    // 4. Medium square [1..9] x [1..9]
    for (let a = 1; a <= 9; a++) {
      for (let b = 1; b <= 9; b++) pushPair(a, b);
    }
    // 5. Extended diagonals & general shifts up to 255
    for (let k = 13; k <= 42; k++) {
      pushPair(k, k);
      pushPair(2 * k, 1);
    }
    for (let odd = 15; odd <= 29; odd += 2) {
      pushPair(odd, odd);
      pushPair(2 * odd, odd);
      pushPair(3 * odd, 1);
    }
  }

  reset(): void {
    this.rng = new SeededRNG(301);
    this.tick = 0;
    this.cursor0 = 0;
    this.cursor1 = 0;
    const perm = Array.from({ length: 255 }, (_, i) => i + 1);
    for (let i = perm.length - 1; i > 0; i--) {
      const j = this.rng.nextInt(0, i);
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    this.trueToSym = new Array(256).fill(0);
    for (let i = 0; i < 255; i++) this.trueToSym[i + 1] = perm[i];
  }

  step(actionId: number): CartridgeStepResult {
    this.tick++;
    const ch = actionId >= 0 ? actionId % 2 : this.tick % 2;
    const raw = new Float32Array(this.rawDim);

    if (ch === 0) {
      const x = this.xs[this.cursor0++ % this.xs.length];
      const out = this.evalLaw(x);
      const sx = this.trueToSym[x];
      const so = this.trueToSym[out];
      raw[0] = 0;
      writeBinary(raw, 1, 8, sx);
      writeBinary(raw, 9, 8, sx);
      writeBinary(raw, 17, 8, so);

      this.lastOp = 'f';
      this.lastA = x;
      this.lastB = x;
      this.lastOut = out;

      return {
        tick: this.tick,
        rawField: raw,
        actionId: 0,
        motorBits: `0${toBits(sx, 8)}`,
        godsEyeLabel: `f(${x}) = ${out}`,
      };
    }

    const [a, b] = this.addPairs[this.cursor1++ % this.addPairs.length];
    const out = a + b;
    const sa = this.trueToSym[a];
    const sb = this.trueToSym[b];
    const so = this.trueToSym[out];
    raw[0] = 1;
    writeBinary(raw, 1, 8, sa);
    writeBinary(raw, 9, 8, sb);
    writeBinary(raw, 17, 8, so);

    this.lastOp = '⊕';
    this.lastA = a;
    this.lastB = b;
    this.lastOut = out;

    return {
      tick: this.tick,
      rawField: raw,
      actionId: 1,
      motorBits: `1${toBits(sa, 8)}${toBits(sb, 8)}`,
      godsEyeLabel: `${a} + ${b} = ${out}`,
    };
  }

  getActionLabel(actionId: number, lang: 'ru' | 'en'): string {
    if (actionId % 2 === 0) return lang === 'ru' ? 'Процесс f(x)' : 'Process f(x)';
    return lang === 'ru' ? 'Слияние x+y' : 'Combine x+y';
  }

  getTrueSummary(lang: 'ru' | 'en'): string {
    if (this.law === '5n+1') {
      return lang === 'ru'
        ? 'Скрытый закон 5n+1: f(2y)=y, f(2y+1)=5(2y+1)+1.'
        : 'Hidden law 5n+1: f(2y)=y, f(2y+1)=5(2y+1)+1.';
    }
    if (this.law === '2n+1') {
      return lang === 'ru'
        ? 'Скрытый закон 2n+1: единый аффинный f(x)=2x+1.'
        : 'Hidden law 2n+1: global affine f(x)=2x+1.';
    }
    return lang === 'ru'
      ? 'Коллатц: f(2y)=y, f(2y+1)=3(2y+1)+1; цикл 4→2→1→4.'
      : 'Collatz: f(2y)=y, f(2y+1)=3(2y+1)+1; cycle 4→2→1→4.';
  }

  getTrueDomainHint(): string {
    return `ℕ⁺ (${this.law})`;
  }

  getVisualState(): CartridgeVisualState {
    const fixedPos: Record<number, [number, number]> = {
      1: [180, 186],
      2: [142, 148],
      4: [218, 148],
    };
    const others = [3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
    const nodes: AlgebraVisualNode[] = Array.from({ length: 20 }, (_, idx) => {
      const n = idx + 1;
      let x = 180;
      let y = 110;
      if (fixedPos[n]) {
        [x, y] = fixedPos[n];
      } else {
        const k = others.indexOf(n);
        const col = k % 6;
        const row = Math.floor(k / 6);
        x = 52 + col * 51 + (row % 2) * 14;
        y = 36 + row * 38;
      }
      return {
        idx,
        trueLabel: `${n}`,
        x,
        y,
        isActiveIn: n === this.lastA || n === this.lastB,
        isActiveOut: n === this.lastOut,
      };
    });
    const clampIdx = (n: number) => (n >= 1 && n <= 20 ? n - 1 : 0);
    return {
      kind: 'algebra',
      title: `ℕ⁺: ${this.law} (1..20)`,
      nodes,
      lastOp: this.lastOp,
      lastA: clampIdx(this.lastA),
      lastB: clampIdx(this.lastB),
      lastOut: clampIdx(this.lastOut),
      lastFormulaTrue:
        this.lastOp === 'f'
          ? `f(${this.lastA}) = ${this.lastOut}`
          : `${this.lastA} + ${this.lastB} = ${this.lastOut}`,
    };
  }
}

// ---------- Cartridge 3b: True Kepler Orbit / Custom Trajectory Data (RCF Synthesis) ----------
function solveKeplerE(M: number, e: number): number {
  let E = M;
  for (let i = 0; i < 10; i++) {
    E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  return E;
}

function toCellG(v: number, G: number): number {
  return Math.max(0, Math.min(G - 1, Math.floor(((v + 1) / 2) * G)));
}

function buildThieleInnesOrbit(opts: {
  a: number;
  e: number;
  period: number;
  iDeg: number;
  omegaDeg: number;
  OmegaDeg: number;
  dt: number;
  m0: number;
  steps: number;
}): [number, number][] {
  const rad = Math.PI / 180;
  const inc = opts.iDeg * rad;
  const w = opts.omegaDeg * rad;
  const Om = opts.OmegaDeg * rad;
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const cO = Math.cos(Om);
  const sO = Math.sin(Om);
  const ci = Math.cos(inc);

  // Thiele-Innes sky-plane projection constants (focus at (0, 0))
  const A = cO * cw - sO * sw * ci;
  const B = sO * cw + cO * sw * ci;
  const F = -cO * sw - sO * cw * ci;
  const G = -sO * sw + cO * cw * ci;

  const b = opts.a * Math.sqrt(1 - opts.e * opts.e);
  const dM = (2 * Math.PI * opts.dt) / opts.period;
  const pts: [number, number][] = [];
  for (let t = 0; t < opts.steps; t++) {
    const M = opts.m0 + t * dM;
    const E = solveKeplerE(M, opts.e);
    const xp = opts.a * (Math.cos(E) - opts.e);
    const yp = b * Math.sin(E);
    pts.push([A * xp + F * yp, B * xp + G * yp]);
  }
  return pts;
}

class KeplerCustomCartridge implements UniversalCartridge {
  readonly id: CartridgeId = 'kepler_custom';
  readonly actionCount = 1;
  readonly isPassive = true;
  readonly titleRu = 'Телескоп';
  readonly titleEn = 'Telescope';
  readonly subtitleRu = 'Пассивная ПЗС-матрица (9/25/100 пикс., без сжатия в 10 бит): S2 у Sgr A*, Марс, Икар.';
  readonly subtitleEn = 'Passive CCD detector (9/25/100 px, no 10-bit squeeze): S2 at Sgr A*, Mars, Icarus.';

  private gridSize: 3 | 5 | 10 = 10;
  private preset: KeplerPresetOption = 's2_sgra';
  private points: [number, number][] = [];
  private customPoints: [number, number][] = [];
  private trueFocus: { x: number; y: number } | undefined;
  private tick = 0;
  private cursor = 0;
  private visual: PlaneVisualState = {
    kind: 'plane',
    law: 'central_inversion',
    input: { x: 0, y: 0 },
    output: { x: 0, y: 0 },
    history: [],
    ccdGrid: { size: 10, inCell: [4, 4], outCell: [4, 4] },
    preset: 's2_sgra',
  };

  get rawDim(): number {
    return this.gridSize * this.gridSize;
  }

  constructor() {
    this.buildPreset();
  }

  setDetectorGridSize(size: 3 | 5 | 10): void {
    this.gridSize = size;
    this.reset();
  }

  getDetectorGridSize(): 3 | 5 | 10 {
    return this.gridSize;
  }

  private buildPreset(): void {
    this.trueFocus = undefined;
    if (this.preset === 's2_sgra') {
      // Star S2 orbiting supermassive black hole Sgr A* (Gillessen et al. 2017 / VLT & Keck)
      // a = 0.1254", e = 0.88466, P = 16.0518 yr, i = 133.818°, ω = 66.13°, Ω = 227.85°
      this.trueFocus = { x: 0, y: 0 };
      this.points = buildThieleInnesOrbit({
        a: 0.1254,
        e: 0.88466,
        period: 16.0518,
        iDeg: 133.818,
        omegaDeg: 66.13,
        OmegaDeg: 227.85,
        dt: 0.34,
        m0: 0.25,
        steps: 90,
      });
    } else if (this.preset === 'mars_brahe') {
      // Planet Mars (NASA/JPL J2000 heliocentric elements — Tycho Brahe / Kepler problem)
      // a = 1.523679 AU, e = 0.093412, P = 686.98 d, i = 1.8506°, ω = 286.502°, Ω = 49.5785°
      this.trueFocus = { x: 0, y: 0 };
      this.points = buildThieleInnesOrbit({
        a: 1.523679,
        e: 0.093412,
        period: 686.98,
        iDeg: 1.8506,
        omegaDeg: 286.502,
        OmegaDeg: 49.5785,
        dt: 16.5,
        m0: 0.1,
        steps: 90,
      });
    } else if (this.preset === 'icarus_jpl') {
      // Asteroid (1566) Icarus (NASA/JPL J2000 elements, high eccentricity!)
      // a = 1.0779 AU, e = 0.8269, P = 408.78 d, i = 22.825°, ω = 31.38°, Ω = 88.01°
      this.trueFocus = { x: 0, y: 0 };
      this.points = buildThieleInnesOrbit({
        a: 1.0779,
        e: 0.8269,
        period: 408.78,
        iDeg: 22.825,
        omegaDeg: 31.38,
        OmegaDeg: 88.01,
        dt: 9.5,
        m0: 0.3,
        steps: 90,
      });
    } else if (this.preset === 'kepler_ellipse') {
      const a = 0.72;
      const e = 0.48;
      const b = a * Math.sqrt(1 - e * e);
      const theta = 0.42;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const cx = 0.08;
      const cy = -0.05;
      const dM = 0.085;
      this.points = [];
      for (let t = 0; t < 120; t++) {
        const M = 0.2 + t * dM;
        const E = solveKeplerE(M, e);
        const xe = a * Math.cos(E);
        const ye = b * Math.sin(E);
        const x = cx + xe * cosT - ye * sinT;
        const y = cy + xe * sinT + ye * cosT;
        this.points.push([x, y]);
      }
      this.trueFocus = { x: cx + a * e * cosT, y: cy + a * e * sinT };
    } else if (this.preset === 'ballistic_parabola') {
      this.points = [];
      for (let t = 0; t < 60; t++) {
        const x = -0.8 + 0.027 * t;
        const y = 0.65 - 1.4 * (x - 0.05) ** 2;
        this.points.push([x, y]);
      }
    } else {
      this.points = this.customPoints.length >= 2 ? [...this.customPoints] : [[0, 0], [0.3, 0.2]];
    }
  }

  private getSpan(): number {
    let maxCoord = 1e-6;
    for (const [x, y] of this.points) {
      maxCoord = Math.max(maxCoord, Math.abs(x), Math.abs(y));
    }
    // Generous focal-plane margin so the optical PSF spot never clips against the CCD border
    return maxCoord * 2.25;
  }

  private frameForPoint(pt: [number, number], span: number): {
    raw: Float32Array;
    cx: number;
    cy: number;
    nx: number;
    ny: number;
  } {
    const G = this.gridSize;
    const nx = this.clampCCD(pt[0], span);
    const ny = this.clampCCD(pt[1], span);
    const pxSize = 2 / G;
    const sig = 0.78 * pxSize;
    const twoSig2 = 2 * sig * sig;
    const raw = new Float32Array(G * G);

    // 16-bit ADU quantized scientific astronomical PSF on G×G detector pixels (zero side-channel!)
    for (let row = 0; row < G; row++) {
      const py = -1 + (row + 0.5) * pxSize;
      const dy = ny - py;
      for (let col = 0; col < G; col++) {
        const px = -1 + (col + 0.5) * pxSize;
        const dx = nx - px;
        const intensity = Math.exp(-(dx * dx + dy * dy) / twoSig2);
        raw[row * G + col] = Math.round(65536 * intensity) / 65536;
      }
    }
    return { raw, cx: toCellG(nx, G), cy: toCellG(ny, G), nx, ny };
  }

  readInitialFrame(): Float32Array {
    if (this.points.length === 0) return new Float32Array(this.rawDim);
    return this.frameForPoint(this.points[0], this.getSpan()).raw;
  }

  setSubOption(opt: string): void {
    if (
      opt === 's2_sgra' ||
      opt === 'mars_brahe' ||
      opt === 'icarus_jpl' ||
      opt === 'kepler_ellipse' ||
      opt === 'ballistic_parabola' ||
      opt === 'custom'
    ) {
      this.preset = opt;
      this.buildPreset();
      this.reset();
    }
  }

  getSubOption(): string {
    return this.preset;
  }

  setCustomPoints(pts: [number, number][]): void {
    this.customPoints = [...pts];
    this.preset = 'custom';
    this.buildPreset();
    this.reset();
  }

  appendCustomPoint(pt: [number, number]): void {
    if (this.preset !== 'custom') {
      this.customPoints = [];
      this.preset = 'custom';
    }
    this.customPoints.push(pt);
    this.buildPreset();
  }

  getCustomPointsText(): string {
    return this.points.map(([x, y]) => `${x.toFixed(5)}, ${y.toFixed(5)}`).join('\n');
  }

  reset(): void {
    this.tick = 0;
    this.cursor = 0;
    const span = this.getSpan();
    const G = this.gridSize;
    const mid = Math.floor(G / 2);
    this.visual = {
      kind: 'plane',
      law: 'central_inversion',
      input: { x: 0, y: 0 },
      output: { x: 0, y: 0 },
      history: [],
      ccdGrid: { size: G, inCell: [mid, mid], outCell: [mid, mid] },
      trueFocus: this.trueFocus
        ? { x: this.clampCCD(this.trueFocus.x, span), y: this.clampCCD(this.trueFocus.y, span) }
        : undefined,
      coordSpan: 1,
      preset: this.preset,
    };
  }

  private clampCCD(v: number, span: number): number {
    return Math.max(-0.95, Math.min(0.95, v / span));
  }

  step(_actionId: number): CartridgeStepResult {
    this.tick++;
    const n = this.points.length;
    if (n < 2) {
      return {
        tick: this.tick,
        rawField: new Float32Array(this.rawDim),
        actionId: 0,
        motorBits: '—',
        godsEyeLabel: 'need >= 2 points',
      };
    }

    const i0 = this.cursor % (n - 1);
    const i1 = i0 + 1;
    this.cursor++;

    const prev = this.points[i0];
    const next = this.points[i1];

    // Emit ONLY the G×G 12-bit optical PSF pixel frame (zero coordinate side-channel!)
    const span = this.getSpan();
    const fPrev = this.frameForPoint(prev, span);
    const fCurr = this.frameForPoint(next, span);

    const hist = [...this.visual.history.slice(-80), { ix: fPrev.nx, iy: fPrev.ny, ox: fCurr.nx, oy: fCurr.ny }];
    this.visual = {
      kind: 'plane',
      law: 'central_inversion',
      input: { x: fPrev.nx, y: fPrev.ny },
      output: { x: fCurr.nx, y: fCurr.ny },
      history: hist,
      ccdGrid: { size: this.gridSize, inCell: [fPrev.cx, fPrev.cy], outCell: [fCurr.cx, fCurr.cy] },
      trueFocus: this.trueFocus
        ? { x: this.clampCCD(this.trueFocus.x, span), y: this.clampCCD(this.trueFocus.y, span) }
        : undefined,
      coordSpan: 1,
      preset: this.preset,
    };

    return {
      tick: this.tick,
      rawField: fCurr.raw,
      actionId: 0,
      motorBits: '—',
      godsEyeLabel: `(${prev[0].toFixed(3)}, ${prev[1].toFixed(3)}) → (${next[0].toFixed(3)}, ${next[1].toFixed(3)})`,
    };
  }

  getActionLabel(_actionId: number, lang: 'ru' | 'en'): string {
    return lang === 'ru'
      ? `Принять кадр ПЗС ${this.gridSize}×${this.gridSize} (${this.rawDim} пикс.)`
      : `Capture ${this.gridSize}×${this.gridSize} CCD frame (${this.rawDim} px)`;
  }

  getTrueSummary(lang: 'ru' | 'en'): string {
    if (this.preset === 's2_sgra') {
      return lang === 'ru'
        ? `Звезда S2 у невидимой черной дыры Sgr A* (Gillessen et al. 2017: a=0.1254", e=0.8847, P=16.05 г., i=133.8°). Детектор: ПЗС ${this.gridSize}×${this.gridSize} (${this.rawDim} пикс.).`
        : `Star S2 orbiting invisible black hole Sgr A* (Gillessen et al. 2017). Detector: ${this.gridSize}×${this.gridSize} CCD (${this.rawDim} px).`;
    }
    if (this.preset === 'mars_brahe') {
      return lang === 'ru'
        ? `Планета Марс, элементы NASA/JPL J2000 (a=1.5237 а.е., e=0.0934, P=686.98 сут.). Детектор: ПЗС ${this.gridSize}×${this.gridSize} (${this.rawDim} пикс.).`
        : `Planet Mars, NASA/JPL J2000 elements. Detector: ${this.gridSize}×${this.gridSize} CCD (${this.rawDim} px).`;
    }
    if (this.preset === 'icarus_jpl') {
      return lang === 'ru'
        ? `Астероид (1566) Икар, элементы NASA/JPL J2000 (a=1.0779 а.е., e=0.8269, P=408.78 сут.). Детектор: ПЗС ${this.gridSize}×${this.gridSize} (${this.rawDim} пикс.).`
        : `Asteroid (1566) Icarus, NASA/JPL J2000 elements. Detector: ${this.gridSize}×${this.gridSize} CCD (${this.rawDim} px).`;
    }
    if (this.preset === 'kepler_ellipse') {
      return lang === 'ru'
        ? `Эталонная орбита Кеплера (e=0.48). Детектор: ПЗС ${this.gridSize}×${this.gridSize} (${this.rawDim} пикс.).`
        : `Reference Kepler orbit (e=0.48). Detector: ${this.gridSize}×${this.gridSize} CCD (${this.rawDim} px).`;
    }
    if (this.preset === 'ballistic_parabola') {
      return lang === 'ru'
        ? 'Баллистическая парабола y = 0.65 − 1.4(x − 0.05)².'
        : 'Ballistic parabola y = 0.65 − 1.4(x − 0.05)².';
    }
    return lang === 'ru'
      ? `Пользовательские точки (${this.points.length} шт.).`
      : `Custom user points (${this.points.length} pts).`;
  }

  getTrueDomainHint(): string {
    return this.preset === 's2_sgra'
      ? `Sky (ΔRA", ΔDec") · ${this.gridSize}×${this.gridSize}`
      : this.preset === 'mars_brahe' || this.preset === 'icarus_jpl'
      ? `Ecliptic (AU) · ${this.gridSize}×${this.gridSize}`
      : `ℝ² (RCF) · ${this.gridSize}×${this.gridSize}`;
  }

  getVisualState(): CartridgeVisualState {
    return this.visual;
  }
}

// ---------- Cartridge 4: Finite Ring Z/8Z (10 bits exact!) ----------
class FiniteZ8Cartridge implements UniversalCartridge {
  readonly id: CartridgeId = 'finite_z8';
  readonly rawDim = 10;
  readonly actionCount = 2;
  readonly titleRu = 'Кольцо Z/8Z';
  readonly titleEn = 'Ring Z/8Z';
  readonly subtitleRu = 'Ровно 10 бит на кадр: делители нуля 2·4=0, char=8, |Aut(+,·)|=1.';
  readonly subtitleEn = 'Exactly 10 bits/frame: zero divisors 2·4=0, char=8, |Aut(+,·)|=1.';

  private rng = new SeededRNG(808);
  private trueToSym: number[] = [0, 1, 2, 3, 4, 5, 6, 7];
  private tick = 0;
  private cursor0 = 0;
  private cursor1 = 0;
  private lastOp = '+';
  private lastA = 0;
  private lastB = 0;
  private lastOut = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.rng = new SeededRNG(808);
    this.tick = 0;
    this.cursor0 = 0;
    this.cursor1 = 0;
    const perm = [0, 1, 2, 3, 4, 5, 6, 7];
    for (let i = 7; i > 0; i--) {
      const j = this.rng.nextInt(0, i);
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    for (let i = 0; i < 8; i++) this.trueToSym[perm[i]] = i;
  }

  step(actionId: number): CartridgeStepResult {
    this.tick++;
    const ch = actionId >= 0 ? actionId % 2 : this.cursor0 <= this.cursor1 ? 0 : 1;
    const pairIdx = (ch === 0 ? this.cursor0++ : this.cursor1++) % 64;
    let aTrue = Math.floor(pairIdx / 8);
    let bTrue = pairIdx % 8;
    if (ch === 1 && pairIdx === 9) {
      aTrue = 2;
      bTrue = 4;
    }

    const outTrue = ch === 0 ? (aTrue + bTrue) % 8 : (aTrue * bTrue) % 8;
    const aSym = this.trueToSym[aTrue];
    const bSym = this.trueToSym[bTrue];
    const outSym = this.trueToSym[outTrue];

    this.lastOp = ch === 0 ? '+' : '·';
    this.lastA = aTrue;
    this.lastB = bTrue;
    this.lastOut = outTrue;

    const raw = new Float32Array(this.rawDim);
    raw[0] = ch;
    writeBinary(raw, 1, 3, aSym);
    writeBinary(raw, 4, 3, bSym);
    writeBinary(raw, 7, 3, outSym);

    return {
      tick: this.tick,
      rawField: raw,
      actionId: ch,
      motorBits: `${ch}${toBits(aSym, 3)}${toBits(bSym, 3)}`,
      godsEyeLabel: `${aTrue} ${this.lastOp} ${bTrue} = ${outTrue} (mod 8)`,
    };
  }

  getActionLabel(actionId: number, lang: 'ru' | 'en'): string {
    return actionId % 2 === 0
      ? lang === 'ru'
        ? 'Канал F₁ (+)'
        : 'Channel F₁ (+)'
      : lang === 'ru'
      ? 'Канал F₂ (·)'
      : 'Channel F₂ (·)';
  }

  getTrueSummary(lang: 'ru' | 'en'): string {
    return lang === 'ru'
      ? 'Кольцо Z/8Z: делители нуля (2·4=0, 4·4=0), char=8, единицы V₄.'
      : 'Ring Z/8Z: zero divisors (2·4=0, 4·4=0), char=8, units V₄.';
  }

  getTrueDomainHint(): string {
    return '8 (Z/8Z)';
  }

  getVisualState(): CartridgeVisualState {
    const nodes: AlgebraVisualNode[] = Array.from({ length: 8 }, (_, i) => {
      const ang = (i / 8) * Math.PI * 2 - Math.PI / 2;
      return {
        idx: i,
        trueLabel: `${i}`,
        x: 180 + Math.cos(ang) * 74,
        y: 110 + Math.sin(ang) * 74,
        isActiveIn: i === this.lastA || i === this.lastB,
        isActiveOut: i === this.lastOut,
      };
    });
    const st: AlgebraVisualState = {
      kind: 'algebra',
      title: 'Z / 8Z',
      nodes,
      lastOp: this.lastOp,
      lastA: this.lastA,
      lastB: this.lastB,
      lastOut: this.lastOut,
      lastFormulaTrue: `${this.lastA} ${this.lastOp} ${this.lastB} = ${this.lastOut}`,
    };
    return st;
  }
}

// ---------- Cartridge 5: Galois Field F_125 = F_5[t]/(t^3 + t + 1) ----------
class GaloisF125Cartridge implements UniversalCartridge {
  readonly id: CartridgeId = 'galois_f125';
  readonly rawDim = 22;
  readonly actionCount = 2;
  readonly titleRu = 'Поле F₁₂₅ = F₅³';
  readonly titleEn = 'Field F₁₂₅ = F₅³';
  readonly subtitleRu = '22 бита → PCA 10 бит (узкое горло): char=5, автоморфизм φ₅(x)=x⁵.';
  readonly subtitleEn = '22 bits → PCA 10 bits (bottleneck): char=5, Frobenius φ₅(x)=x⁵.';

  private elems: [number, number, number][] = [];
  private trueToSym: number[] = [];
  private rng = new SeededRNG(2026);
  private tick = 0;
  private cursorByCh: [number, number] = [0, 0];
  private prevPairByCh: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  private lastOp = '+';
  private lastA = 0;
  private lastB = 0;
  private lastOut = 0;

  constructor() {
    for (let c = 0; c < 5; c++) {
      for (let b = 0; b < 5; b++) {
        for (let a = 0; a < 5; a++) {
          this.elems.push([a, b, c]);
        }
      }
    }
    this.reset();
  }

  private idxOf(a: number, b: number, c: number): number {
    return (((c % 5) + 5) % 5) * 25 + (((b % 5) + 5) % 5) * 5 + (((a % 5) + 5) % 5);
  }

  private addF(i: number, j: number): number {
    const [a1, b1, c1] = this.elems[i];
    const [a2, b2, c2] = this.elems[j];
    return this.idxOf(a1 + a2, b1 + b2, c1 + c2);
  }

  private mulF(i: number, j: number): number {
    const x = this.elems[i];
    const y = this.elems[j];
    const d = [0, 0, 0, 0, 0];
    for (let u = 0; u < 3; u++) {
      for (let v = 0; v < 3; v++) {
        d[u + v] = (d[u + v] + x[u] * y[v]) % 5;
      }
    }
    return this.idxOf(d[0] + 4 * d[3], d[1] + 4 * d[3] + 4 * d[4], d[2] + 4 * d[4]);
  }

  reset(): void {
    this.rng = new SeededRNG(2026);
    this.tick = 0;
    this.cursorByCh = [0, 0];
    this.prevPairByCh = [
      [0, 0],
      [0, 0],
    ];
    const perm = Array.from({ length: 125 }, (_, i) => i);
    for (let i = 124; i > 0; i--) {
      const j = this.rng.nextInt(0, i);
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    this.trueToSym = new Array(125);
    for (let i = 0; i < 125; i++) this.trueToSym[perm[i]] = i;
  }

  step(actionId: number): CartridgeStepResult {
    this.tick++;
    const ch = actionId >= 0 ? actionId % 2 : this.tick % 2;
    const cIdx = this.cursorByCh[ch]++;
    let aTrue = 0;
    let bTrue = 0;
    if (cIdx < 3) {
      aTrue = cIdx === 0 ? 0 : 1;
      bTrue = this.rng.nextInt(0, 4);
    } else if (cIdx % 2 === 1 && this.prevPairByCh[ch][0] !== this.prevPairByCh[ch][1]) {
      [bTrue, aTrue] = this.prevPairByCh[ch];
    } else {
      const span = cIdx < 24 ? 10 : 125;
      aTrue = this.rng.nextInt(0, span - 1);
      bTrue = this.rng.nextInt(0, span - 1);
    }
    this.prevPairByCh[ch] = [aTrue, bTrue];

    const outTrue = ch === 0 ? this.addF(aTrue, bTrue) : this.mulF(aTrue, bTrue);
    const aSym = this.trueToSym[aTrue];
    const bSym = this.trueToSym[bTrue];
    const outSym = this.trueToSym[outTrue];

    this.lastOp = ch === 0 ? '+' : '·';
    this.lastA = aTrue;
    this.lastB = bTrue;
    this.lastOut = outTrue;

    const raw = new Float32Array(this.rawDim);
    raw[0] = ch;
    writeBinary(raw, 1, 7, aSym);
    writeBinary(raw, 8, 7, bSym);
    writeBinary(raw, 15, 7, outSym);

    return {
      tick: this.tick,
      rawField: raw,
      actionId: ch,
      motorBits: `${ch}${toBits(aSym, 7)}${toBits(bSym, 7)}`,
      godsEyeLabel: `(${this.elems[aTrue].join(',')}) ${this.lastOp} (${this.elems[bTrue].join(',')}) = (${this.elems[outTrue].join(',')})`,
    };
  }

  getActionLabel(actionId: number, lang: 'ru' | 'en'): string {
    return actionId % 2 === 0
      ? lang === 'ru'
        ? 'Канал F₁ (+)'
        : 'Channel F₁ (+)'
      : lang === 'ru'
      ? 'Канал F₂ (·)'
      : 'Channel F₂ (·)';
  }

  getTrueSummary(lang: 'ru' | 'en'): string {
    return lang === 'ru'
      ? 'F₁₂₅ = F₅[t]/(t³+t+1): char=5, |dcl(∅)|=5 (F₅), автоморфизм φ₅(x)=x⁵.'
      : 'F₁₂₅ = F₅[t]/(t³+t+1): char=5, |dcl(∅)|=5 (F₅), Frobenius φ₅(x)=x⁵.';
  }

  getTrueDomainHint(): string {
    return '125 (5³)';
  }

  getVisualState(): CartridgeVisualState {
    // 125 elements arranged in a crisp 5x5x5 projected lattice (zoomable with mouse wheel!)
    const nodes: AlgebraVisualNode[] = this.elems.map(([a, b, c], idx) => ({
      idx,
      trueLabel: `${a}${b}${c}`,
      x: 24 + c * 66 + a * 11,
      y: 28 + b * 36 + (c % 2) * 8,
      isActiveIn: idx === this.lastA || idx === this.lastB,
      isActiveOut: idx === this.lastOut,
    }));
    return {
      kind: 'algebra',
      title: 'F₁₂₅ = F₅[t]/(t³+t+1) [5×5×5]',
      nodes,
      lastOp: this.lastOp,
      lastA: this.lastA,
      lastB: this.lastB,
      lastOut: this.lastOut,
      lastFormulaTrue: `(${this.elems[this.lastA].join(',')}) ${this.lastOp} (${this.elems[this.lastB].join(',')}) = (${this.elems[this.lastOut].join(',')})`,
    };
  }
}

// ---------- Cartridge 7: Infinite Worlds Z vs Q (NO hint bit — pure diagonal search y+y=c1) ----------
class InfiniteZQCartridge implements UniversalCartridge {
  readonly id: CartridgeId = 'infinite_zq';
  readonly rawDim = 13; // 1 ch + 4b A + 4b B + 4b Out (NO witness hint bit!)
  readonly actionCount = 2;
  readonly titleRu = 'Целые Z / Рац. Q';
  readonly titleEn = 'Integers Z / Rat. Q';
  readonly subtitleRu = 'Бесконечная арифметика: разделение Z и Q уравнением ∃y (y + y = c₁).';
  readonly subtitleEn = 'Infinite arithmetic: separating Z vs Q via ∃y (y + y = c₁).';

  private mode: ZQWorldOption = 'Z';
  private tick = 0;
  private cursor0 = 0;
  private cursor1 = 0;
  private cursorMixed = 0;
  private readonly valsZ = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 9];
  private readonly valsZMixed = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  private readonly permZMixed = [10, 4, 13, 1, 8, 15, 2, 11, 6, 0, 14, 5, 9, 3, 12, 7];
  private readonly triplesZMixed: { a: number; b: number; out: number; op: string }[];
  private readonly pairsZ0: [number, number][] = [
    [0, 0], [0, 1], [1, 0], [1, 1], [-1, -1], [2, 2], [3, 3], [-1, 1],
    [1, -1], [2, -2], [-2, 2], [3, -3], [-3, 3],
    [1, 2], [2, 1], [0, 2], [2, 0], [0, 3], [3, 0], [-1, 2],
  ];
  private readonly pairsZ1: [number, number][] = [
    [1, 1], [1, 2], [2, 1], [1, -1], [-1, 1], [0, 1], [1, 0],
    [2, 2], [2, 3], [3, 2], [-1, -1], [3, 3], [0, 2], [2, 0],
  ];

  private readonly valsQ = [-2, -1.5, -1, -0.5, 0, 0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4];
  private readonly pairsQ0: [number, number][] = [
    [0, 0], [0, 1], [1, 0], [0.5, 0.5], [1, 1], [0, 0.5], [0.5, 0],
    [-0.5, -0.5], [-1, -1], [0.5, 1], [1, 0.5], [1, -0.5], [-0.5, 1],
    [2, 2], [-0.5, 0.5], [0.5, -0.5], [1, 2], [2, 1], [0, 2], [2, 0],
  ];
  private readonly pairsQ1: [number, number][] = [
    [1, 1], [1, 2], [2, 1], [1, 0.5], [0.5, 1], [0, 1], [1, 0], [0, 0.5], [0.5, 0],
    [0.5, 2], [2, 0.5], [0.5, 0.5], [-1, 1], [1, -1], [2, 2], [0, 2], [2, 0],
  ];

  private lastOp = '+';
  private lastA = 3;
  private lastB = 4;
  private lastOut = 4;

  constructor() {
    const valSet = new Set(this.valsZMixed);
    const seen = new Set<string>();
    const sched: { a: number; b: number; out: number; op: string }[] = [];
    const addPair = (x: number, y: number) => {
      if (valSet.has(x + y)) {
        const k1 = `${x},${y},${x + y}`;
        if (!seen.has(k1)) {
          seen.add(k1);
          sched.push({ a: x, b: y, out: x + y, op: '+' });
        }
      }
      if (valSet.has(x * y)) {
        const k2 = `${x},${y},${x * y}`;
        if (!seen.has(k2)) {
          seen.add(k2);
          sched.push({ a: x, b: y, out: x * y, op: '·' });
        }
      }
    };
    for (const y of this.valsZMixed) {
      addPair(0, y);
      addPair(1, y);
      addPair(y, 1);
      addPair(y, 0);
    }
    for (const x of [-2, -1, 0, 1, 2, 3, 4]) {
      for (const y of [-2, -1, 0, 1, 2, 3, 4]) {
        addPair(x, y);
      }
    }
    this.triplesZMixed = sched;
  }

  setSubOption(opt: string): void {
    this.mode = opt === 'Q' ? 'Q' : opt === 'Z_mixed' ? 'Z_mixed' : 'Z';
  }

  getSubOption(): string {
    return this.mode;
  }

  reset(): void {
    this.tick = 0;
    this.cursor0 = 0;
    this.cursor1 = 0;
    this.cursorMixed = 0;
  }

  private getVals(): number[] {
    return this.mode === 'Q' ? this.valsQ : this.mode === 'Z_mixed' ? this.valsZMixed : this.valsZ;
  }

  private valToIdx(v: number): number {
    const vals = this.getVals();
    const idx = vals.indexOf(v);
    return idx >= 0 ? idx : 0;
  }

  step(actionId: number): CartridgeStepResult {
    this.tick++;
    if (this.mode === 'Z_mixed') {
      const item = this.triplesZMixed[this.cursorMixed++ % this.triplesZMixed.length];
      const aIdx = this.valToIdx(item.a);
      const bIdx = this.valToIdx(item.b);
      const outIdx = this.valToIdx(item.out);
      const ca = this.permZMixed[aIdx];
      const cb = this.permZMixed[bIdx];
      const co = this.permZMixed[outIdx];

      this.lastOp = 'R';
      this.lastA = aIdx;
      this.lastB = bIdx;
      this.lastOut = outIdx;

      const raw = new Float32Array(this.rawDim);
      raw[0] = 0;
      writeBinary(raw, 1, 4, ca);
      writeBinary(raw, 5, 4, cb);
      writeBinary(raw, 9, 4, co);

      return {
        tick: this.tick,
        rawField: raw,
        actionId: 0,
        motorBits: `0${toBits(ca, 4)}${toBits(cb, 4)}`,
        godsEyeLabel: `R(${item.a}, ${item.b}, ${item.out}) [${item.a}${item.op}${item.b}=${item.out}, Z_mixed]`,
      };
    }

    const ch = actionId >= 0 ? actionId % 2 : this.cursor0 <= this.cursor1 ? 0 : 1;
    const pairs =
      this.mode === 'Q'
        ? ch === 0
          ? this.pairsQ0
          : this.pairsQ1
        : ch === 0
        ? this.pairsZ0
        : this.pairsZ1;
    const [aVal, bVal] = pairs[(ch === 0 ? this.cursor0++ : this.cursor1++) % pairs.length];
    const outVal = ch === 0 ? aVal + bVal : aVal * bVal;

    const aIdx = this.valToIdx(aVal);
    const bIdx = this.valToIdx(bVal);
    const outIdx = this.valToIdx(outVal);

    this.lastOp = ch === 0 ? '+' : '·';
    this.lastA = aIdx;
    this.lastB = bIdx;
    this.lastOut = outIdx;

    const raw = new Float32Array(this.rawDim);
    raw[0] = ch;
    writeBinary(raw, 1, 4, aIdx);
    writeBinary(raw, 5, 4, bIdx);
    writeBinary(raw, 9, 4, outIdx);

    return {
      tick: this.tick,
      rawField: raw,
      actionId: ch,
      motorBits: `${ch}${toBits(aIdx, 4)}${toBits(bIdx, 4)}`,
      godsEyeLabel: `${aVal} ${this.lastOp} ${bVal} = ${outVal} [${this.mode}]`,
    };
  }

  getActionLabel(actionId: number, lang: 'ru' | 'en'): string {
    if (this.mode === 'Z_mixed') {
      return lang === 'ru' ? 'Смешанный канал R(x,y,z)' : 'Mixed channel R(x,y,z)';
    }
    return actionId % 2 === 0
      ? lang === 'ru'
        ? 'Канал F₁ (+)'
        : 'Channel F₁ (+)'
      : lang === 'ru'
      ? 'Канал F₂ (·)'
      : 'Channel F₂ (·)';
  }

  getTrueSummary(lang: 'ru' | 'en'): string {
    if (this.mode === 'Z_mixed') {
      return lang === 'ru'
        ? 'Один смешанный предикат R(x,y,z) ⇔ (x+y=z ∨ x·y=z) на Z: изобретение +, · в Режиме II.'
        : 'Single mixed predicate R(x,y,z) ⇔ (x+y=z ∨ x·y=z) on Z: Mode II predicate invention of +, ·.';
    }
    return this.mode === 'Z'
      ? lang === 'ru'
        ? 'Кольцо целых Z: уравнение y + y = 1 неразрешимо (дискретность).'
        : 'Integers Z: y + y = 1 has no solution (discrete).'
      : lang === 'ru'
      ? 'Поле рациональных Q: уравнение y + y = 1 имеет решение y = 1/2 (делимость).'
      : 'Rationals Q: y + y = 1 has solution y = 1/2 (divisible).';
  }

  getTrueDomainHint(): string {
    return this.mode === 'Q' ? '∞ (Q)' : this.mode === 'Z_mixed' ? '∞ (⟨Z; R⟩)' : '∞ (Z)';
  }

  getVisualState(): CartridgeVisualState {
    const vals = this.getVals();
    const nodes: AlgebraVisualNode[] = vals.map((v, i) => ({
      idx: i,
      trueLabel: v === 0.5 ? '1/2' : v === -0.5 ? '-1/2' : v === 0.25 ? '1/4' : v === 1.5 ? '3/2' : v === -1.5 ? '-3/2' : v === 2.5 ? '5/2' : `${v}`,
      x: 22 + (i / (vals.length - 1)) * 316,
      y: Number.isInteger(v) ? 115 : 78,
      isActiveIn: i === this.lastA || i === this.lastB,
      isActiveOut: i === this.lastOut,
    }));
    return {
      kind: 'algebra',
      title:
        this.mode === 'Z_mixed'
          ? '⟨ℤ; R(x,y,z)⟩ (смешанный канал +∨·)'
          : this.mode === 'Z'
          ? 'ℤ (числовая прямая)'
          : 'ℚ (плотная прямая с 1/2)',
      nodes,
      lastOp: this.lastOp,
      lastA: this.lastA,
      lastB: this.lastB,
      lastOut: this.lastOut,
      lastFormulaTrue:
        this.mode === 'Z_mixed'
          ? `R(${vals[this.lastA] ?? '?'}, ${vals[this.lastB] ?? '?'}, ${vals[this.lastOut] ?? '?'})`
          : `${vals[this.lastA] ?? '?'} ${this.lastOp} ${vals[this.lastB] ?? '?'} = ${vals[this.lastOut] ?? '?'}`,
      extraMode: this.mode,
    };
  }
}

// =========================================================================
// Tetrahedron Rotation Group A₄ (4 labeled vertices, 12 even permutations)
// =========================================================================

type Perm4 = [number, number, number, number];

function composePerm4(p: Perm4, q: Perm4): Perm4 {
  return [p[q[0]], p[q[1]], p[q[2]], p[q[3]]];
}

function perm4Parity(p: Perm4): number {
  let inv = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      if (p[i] > p[j]) inv++;
    }
  }
  return inv % 2;
}

function enumerateA4(): Perm4[] {
  const res: Perm4[] = [];
  const rec = (cur: number[], used: boolean[]) => {
    if (cur.length === 4) {
      const p = [...cur] as Perm4;
      if (perm4Parity(p) === 0) res.push(p);
      return;
    }
    for (let v = 0; v < 4; v++) {
      if (used[v]) continue;
      used[v] = true;
      cur.push(v);
      rec(cur, used);
      cur.pop();
      used[v] = false;
    }
  };
  rec([], [false, false, false, false]);
  return res;
}

function perm4Key(p: Perm4): string {
  return p.join('');
}

function formatPerm4Cycle(p: Perm4): string {
  const seen = [false, false, false, false];
  const cycles: string[] = [];
  for (let i = 0; i < 4; i++) {
    if (seen[i]) continue;
    const cyc: number[] = [];
    let cur = i;
    while (!seen[cur]) {
      seen[cur] = true;
      cyc.push(cur + 1);
      cur = p[cur];
    }
    if (cyc.length > 1) cycles.push(`(${cyc.join(' ')})`);
  }
  return cycles.length === 0 ? 'e' : cycles.join('');
}

function perm4Order(p: Perm4): number {
  let cur: Perm4 = p;
  for (let k = 1; k <= 4; k++) {
    if (cur[0] === 0 && cur[1] === 1 && cur[2] === 2 && cur[3] === 3) return k;
    cur = composePerm4(cur, p);
  }
  return 1;
}

function encodePerm4Bits(target: Float32Array, offset: number, p: Perm4): void {
  for (let i = 0; i < 4; i++) {
    writeBinary(target, offset + i * 2, 2, p[i]);
  }
}

function perm4ToBits(p: Perm4): string {
  return p.map((v) => toBits(v, 2)).join('');
}

export class TetrahedronA4Cartridge implements WorldCartridge {
  readonly id: CartridgeId = 'tetrahedron';
  readonly rawDim = 24; // 3 slots × 8 bits (4 vertices × 2 bits each, full exact visibility!)
  readonly actionCount = 1;
  readonly titleRu = 'Тетраэдр (A₄)';
  readonly titleEn = 'Tetrahedron (A₄)';
  readonly subtitleRu = 'Вращения правильного тетраэдра: 4 вершины (8 бит/состояние, 12 ориентаций A₄)';
  readonly subtitleEn = 'Regular tetrahedron rotations: 4 vertices (8 bits/state, 12 A₄ orientations)';

  private readonly elements: Perm4[];
  private readonly keyToIdx: Map<string, number>;
  private readonly schedule: [number, number][];
  private tick = 0;
  private lastA = 0;
  private lastB = 0;
  private lastOut = 0;

  constructor() {
    this.elements = enumerateA4();
    this.keyToIdx = new Map();
    this.elements.forEach((p, idx) => this.keyToIdx.set(perm4Key(p), idx));

    const mul = (a: number, b: number): number =>
      this.keyToIdx.get(perm4Key(composePerm4(this.elements[a], this.elements[b])))!;
    const invOf = (a: number): number => {
      for (let b = 0; b < 12; b++) {
        if (mul(a, b) === 0 && mul(b, a) === 0) return b;
      }
      return 0;
    };

    const sched: [number, number][] = [];
    const seen = new Set<string>();
    const pushPair = (a: number, b: number) => {
      const k = `${a},${b}`;
      if (!seen.has(k)) {
        seen.add(k);
        sched.push([a, b]);
      }
    };

    // 1. Identity rows/columns (reveals c₀ = e in dcl(∅))
    for (let j = 0; j < 12; j++) {
      pushPair(0, j);
      pushPair(j, 0);
    }
    // 2. Two-sided inverses for all 12 orientations
    for (let j = 1; j < 12; j++) {
      const ij = invOf(j);
      pushPair(j, ij);
      pushPair(ij, j);
    }
    // 3. Explicit non-commuting pairs (vertex 3-cycles)
    const threeCycles = this.elements
      .map((p, i) => ({ i, ord: perm4Order(p) }))
      .filter((x) => x.ord === 3)
      .map((x) => x.i);
    for (let i = 0; i < threeCycles.length; i++) {
      for (let j = i + 1; j < threeCycles.length; j++) {
        const a = threeCycles[i];
        const b = threeCycles[j];
        if (mul(a, b) !== mul(b, a)) {
          pushPair(a, b);
          pushPair(b, a);
        }
      }
    }
    // 4. Fill out the rest of the 12×12 Cayley table systematically for associativity & cancellation
    for (let a = 0; a < 12; a++) {
      for (let b = 0; b < 12; b++) {
        pushPair(a, b);
      }
    }
    this.schedule = sched;
  }

  reset(): void {
    this.tick = 0;
    this.lastA = 0;
    this.lastB = 0;
    this.lastOut = 0;
  }

  step(_actionId: number): CartridgeStepResult {
    const [aIdx, bIdx] = this.schedule[this.tick % this.schedule.length];
    this.tick++;
    const pA = this.elements[aIdx];
    const pB = this.elements[bIdx];
    const pOut = composePerm4(pA, pB);
    const outIdx = this.keyToIdx.get(perm4Key(pOut))!;

    this.lastA = aIdx;
    this.lastB = bIdx;
    this.lastOut = outIdx;

    const raw = new Float32Array(this.rawDim);
    encodePerm4Bits(raw, 0, pA);
    encodePerm4Bits(raw, 8, pB);
    encodePerm4Bits(raw, 16, pOut);

    return {
      tick: this.tick,
      rawField: raw,
      actionId: 0,
      motorBits: `${perm4ToBits(pA)}${perm4ToBits(pB)}`,
      godsEyeLabel: `${formatPerm4Cycle(pA)} ∘ ${formatPerm4Cycle(pB)} = ${formatPerm4Cycle(pOut)} [A₄]`,
    };
  }

  getActionLabel(_actionId: number, lang: 'ru' | 'en'): string {
    return lang === 'ru' ? 'Композиция вращений (a ∘ b)' : 'Rotation composition (a ∘ b)';
  }

  getTrueSummary(lang: 'ru' | 'en'): string {
    return lang === 'ru'
      ? 'Неабелева группа вращений правильного тетраэдра A₄ (|G| = 12): ассоциативна, с единицей e и обратными, но a∘b ≠ b∘a.'
      : 'Non-abelian rotation group of a regular tetrahedron A₄ (|G| = 12): associative, identity e, inverses, and a∘b ≠ b∘a.';
  }

  getTrueDomainHint(): string {
    return 'A₄ (12 ориентаций)';
  }

  getVisualState(): TetrahedronVisualState {
    const permA = this.elements[this.lastA];
    const permB = this.elements[this.lastB];
    const permOut = this.elements[this.lastOut];
    return {
      kind: 'tetrahedron',
      permA,
      permB,
      permOut,
      cycleA: formatPerm4Cycle(permA),
      cycleB: formatPerm4Cycle(permB),
      cycleOut: formatPerm4Cycle(permOut),
      orderA: perm4Order(permA),
      orderB: perm4Order(permB),
      orderOut: perm4Order(permOut),
      rawBitsOut: perm4ToBits(permOut),
    };
  }
}

// =========================================================================
// Non-Associative Non-Commutative Loop of Order 8 (intercalate-perturbed Z₂³)
// =========================================================================

export class NonAssocLoop8Cartridge implements WorldCartridge {
  readonly id: CartridgeId = 'loop_8';
  readonly rawDim = 10; // 1 channel bit + 3 equal 3-bit slots (a, b, a ⊕ b)
  readonly actionCount = 1;
  readonly titleRu = 'Лупа (8)';
  readonly titleEn = 'Loop (8)';
  readonly subtitleRu = 'Неассоциативная некоммутативная лупа порядка 8: 4 измененные клетки (интеркалатный подквадрат 2×2) в таблице Z₂³';
  readonly subtitleEn = 'Non-associative non-commutative loop of order 8: 4 changed cells (2×2 intercalate) in Z₂³';

  private readonly table: number[][];
  private readonly perm: number[] = [6, 3, 0, 5, 2, 7, 1, 4]; // fixed scrambled 3-bit labels (e = 110)
  private readonly schedule: [number, number][];
  private tick = 0;
  private lastA = 0;
  private lastB = 0;
  private lastOut = 0;

  constructor() {
    const t: number[][] = Array.from({ length: 8 }, (_, i) =>
      Array.from({ length: 8 }, (_, j) => i ^ j)
    );
    // Swap intercalate on rows {4,5}, cols {6,7}: preserves Latin square, identity 0, inverses,
    // while breaking commutativity ((4,6)) and associativity ((2,4,6)).
    t[4][6] = 3;
    t[4][7] = 2;
    t[5][6] = 2;
    t[5][7] = 3;
    this.table = t;

    const sched: [number, number][] = [];
    const seen = new Set<string>();
    const push = (a: number, b: number) => {
      const k = `${a},${b}`;
      if (!seen.has(k)) {
        seen.add(k);
        sched.push([a, b]);
      }
    };
    // 1. Identity rows & cols (0 is identity)
    for (let j = 0; j < 8; j++) {
      push(0, j);
      push(j, 0);
    }
    // 2. Two-sided inverses (every element is self-inverse)
    for (let j = 1; j < 8; j++) push(j, j);
    // 3. Critical non-commuting & non-associative triples
    for (const [a, b] of [
      [4, 6], [6, 4], [2, 4], [4, 2], [2, 6], [6, 2], [0, 6], [5, 7], [7, 5],
    ] as [number, number][]) {
      push(a, b);
    }
    // 4. All remaining cells of the 8×8 Cayley table
    for (let a = 0; a < 8; a++) {
      for (let b = 0; b < 8; b++) push(a, b);
    }
    this.schedule = sched;
  }

  reset(): void {
    this.tick = 0;
    this.lastA = 0;
    this.lastB = 0;
    this.lastOut = 0;
  }

  step(_actionId: number): CartridgeStepResult {
    const [a, b] = this.schedule[this.tick % this.schedule.length];
    const out = this.table[a][b];
    this.tick++;
    this.lastA = a;
    this.lastB = b;
    this.lastOut = out;

    const ca = this.perm[a];
    const cb = this.perm[b];
    const co = this.perm[out];
    const raw = new Float32Array(this.rawDim);
    raw[0] = 0;
    writeBinary(raw, 1, 3, ca);
    writeBinary(raw, 4, 3, cb);
    writeBinary(raw, 7, 3, co);

    return {
      tick: this.tick,
      rawField: raw,
      actionId: 0,
      motorBits: `0${toBits(ca, 3)}${toBits(cb, 3)}`,
      godsEyeLabel: `e${a} ⊕ e${b} = e${out} [Loop₈]`,
    };
  }

  getActionLabel(_actionId: number, lang: 'ru' | 'en'): string {
    return lang === 'ru' ? 'Бинарная операция (a ⊕ b)' : 'Binary operation (a ⊕ b)';
  }

  getTrueSummary(lang: 'ru' | 'en'): string {
    return lang === 'ru'
      ? 'Неассоциативная некоммутативная лупа порядка 8 (единица, обратные, сокращение; контрпример к ассоциативности и коммутативности).'
      : 'Non-associative non-commutative loop of order 8 (identity, inverses, cancellation; fails associativity and commutativity).';
  }

  getTrueDomainHint(): string {
    return 'Loop₈ (8 элементов)';
  }

  getVisualState(): AlgebraVisualState {
    const nodes: AlgebraVisualNode[] = Array.from({ length: 8 }, (_, i) => {
      const ang = (2 * Math.PI * i) / 8 - Math.PI / 2;
      return {
        idx: i,
        trueLabel: i === 0 ? 'e' : `g${i}`,
        x: 180 + Math.cos(ang) * 76,
        y: 112 + Math.sin(ang) * 74,
        isActiveIn: i === this.lastA || i === this.lastB,
        isActiveOut: i === this.lastOut,
      };
    });
    return {
      kind: 'algebra',
      title: 'Лупа порядка 8 (возмущенная Z₂³)',
      nodes,
      lastOp: '⊕',
      lastA: this.lastA,
      lastB: this.lastB,
      lastOut: this.lastOut,
      lastFormulaTrue: `g${this.lastA} ⊕ g${this.lastB} = g${this.lastOut}`,
    };
  }
}

export function createCartridge(id: CartridgeId): UniversalCartridge {
  switch (id) {
    case 'projective_cp1':
      return new ProjectiveCP1Cartridge();
    case 'plane_inv':
      return new PlaneCartridge();
    case 'kepler_custom':
      return new KeplerCustomCartridge();
    case 'tetrahedron':
      return new TetrahedronA4Cartridge();
    case 'loop_8':
      return new NonAssocLoop8Cartridge();
    case 'collatz':
      return new CollatzCartridge();
    case 'finite_z8':
      return new FiniteZ8Cartridge();
    case 'galois_f125':
      return new GaloisF125Cartridge();
    case 'infinite_zq':
      return new InfiniteZQCartridge();
  }
}

export const ALL_CARTRIDGE_IDS: CartridgeId[] = [
  'infinite_zq',
  'projective_cp1',
  'plane_inv',
  'kepler_custom',
  'tetrahedron',
  'loop_8',
  'collatz',
  'finite_z8',
  'galois_f125',
];
