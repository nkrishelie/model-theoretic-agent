import { SeededRNG } from './world';

export type PlaneLawId = 'central_inversion' | 'mirror_axis' | 'rotation_90' | 'attractor_snap';

export interface PlanePoint {
  x: number; // continuous in [-1, 1]
  y: number; // continuous in [-1, 1]
}

/** 5x5 binary photoreceptor matrix (25 binary sensors {0, 1}) */
export const GRID_SIZE = 5;
export const RETINA_DIM = GRID_SIZE * GRID_SIZE;

export interface PlaneEvent {
  tick: number;
  source: 'passive' | 'mouse' | 'agent';
  /** Pure binary 25-bit vectors {0, 1} from the 5x5 retina receptor (NO continuous coords!) */
  inputBits: Uint8Array;
  outputBits: Uint8Array;
  /** Optional 26th binary channel: irrelevant flash bit (0 or 1) when noiseFlash is enabled */
  flashBit: 0 | 1 | null;
  /** Optional empirical neighbor pairs discovered via local motor shift N(x, y) */
  neighborSamples?: [Uint8Array, Uint8Array][];
  /** Optional 4-bit micro-shift boundary code ('1' if shifted cell != base cell in +x,-x,+y,-y) */
  inputMicroCode?: string;
  outputMicroCode?: string;
  /** Strictly for left-panel continuous universe rendering & God's Eye; never read by Demiurge */
  godsEye: {
    law: PlaneLawId;
    center: PlanePoint;
    angleRad: number;
    input: PlanePoint;
    output: PlanePoint;
    inputCell: number;
    outputCell: number;
  };
}

export interface PlaneWorldConfig {
  law: PlaneLawId;
  sigma: number; // bit-flip / boundary noise probability in [0, 0.3]
  noiseFlash: boolean; // 26th irrelevant bit for reduct demo
  allowMotorShift: boolean; // enables local motor shift -> empirical Adj(x, y)
  offsetCenter: boolean; // slight continuous offset relative to 5x5 grid (resolution limit demo)
  superResolution?: boolean; // eye micro-shifts M^eq (finer than 1 retina pixel)
  seed: number;
}

export function cellToCenter(cellIdx: number): PlanePoint {
  const ix = cellIdx % GRID_SIZE;
  const iy = Math.floor(cellIdx / GRID_SIZE);
  // Map 0..4 to centers -0.8, -0.4, 0.0, 0.4, 0.8 (iy=0 is top y=+0.8, iy=4 is bottom y=-0.8)
  return {
    x: -0.8 + ix * 0.4,
    y: 0.8 - iy * 0.4,
  };
}

export function pointToCell(p: PlanePoint): number {
  const ix = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(((p.x + 1) / 2) * GRID_SIZE)));
  const iy = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(((1 - p.y) / 2) * GRID_SIZE)));
  return iy * GRID_SIZE + ix;
}

export class PlaneWorld {
  private config: PlaneWorldConfig;
  private rng: SeededRNG;
  private center: PlanePoint;
  private angleRad: number;
  private tickCount = 0;

  constructor(config: PlaneWorldConfig) {
    this.config = { ...config };
    this.rng = new SeededRNG(config.seed);
    this.center = config.offsetCenter ? { x: 0.14, y: -0.09 } : { x: 0, y: 0 };
    // Vertical axis x = 0 (angleRad = PI/2) so central column (5 cells) is fixed under mirror_axis
    this.angleRad = Math.PI / 2;
  }

  public updateConfig(partial: Partial<PlaneWorldConfig>): void {
    this.config = { ...this.config, ...partial };
    if (partial.offsetCenter !== undefined) {
      this.center = partial.offsetCenter ? { x: 0.14, y: -0.09 } : { x: 0, y: 0 };
    }
  }

  public setLawKeepMemory(law: PlaneLawId): void {
    this.config = { ...this.config, law };
  }

  public getConfig(): PlaneWorldConfig {
    return { ...this.config };
  }

  public getTick(): number {
    return this.tickCount;
  }

  /**
   * Projects a continuous Euclidean point p ∈ [-1, 1]^2 onto the 5x5 binary retina {0, 1}^25.
   */
  private projectToBinaryRetina(p: PlanePoint): { bits: Uint8Array; cell: number } {
    const cell = pointToCell(p);
    const bits = new Uint8Array(RETINA_DIM);
    bits[cell] = 1;

    // Optional bit-flip noise on a neighboring receptor cell
    if (this.config.sigma > 0 && this.rng.next() < this.config.sigma) {
      const ix = cell % GRID_SIZE;
      const iy = Math.floor(cell / GRID_SIZE);
      const neighbors: number[] = [];
      if (ix > 0) neighbors.push(iy * GRID_SIZE + (ix - 1));
      if (ix < GRID_SIZE - 1) neighbors.push(iy * GRID_SIZE + (ix + 1));
      if (iy > 0) neighbors.push((iy - 1) * GRID_SIZE + ix);
      if (iy < GRID_SIZE - 1) neighbors.push((iy + 1) * GRID_SIZE + ix);
      if (neighbors.length > 0) {
        const noisyCell = this.rng.pick(neighbors);
        bits[noisyCell] = 1;
      }
    }

    return { bits, cell };
  }

  /**
   * Continuous physical law on Euclidean plane [-1, 1]^2.
   */
  private transform(p: PlanePoint): PlanePoint {
    const cx = this.center.x;
    const cy = this.center.y;
    const dx = p.x - cx;
    const dy = p.y - cy;

    let out: PlanePoint;
    switch (this.config.law) {
      case 'central_inversion':
        out = { x: cx - dx, y: cy - dy };
        break;
      case 'mirror_axis': {
        // Reflection across vertical line x = cx (angleRad = PI/2 => x' = cx - dx, y' = y)
        const c2 = Math.cos(2 * this.angleRad);
        const s2 = Math.sin(2 * this.angleRad);
        out = {
          x: cx + dx * c2 + dy * s2,
          y: cy + dx * s2 - dy * c2,
        };
        break;
      }
      case 'rotation_90':
        // Counter-clockwise 90 deg rotation around (cx, cy)
        out = { x: cx - dy, y: cy + dx };
        break;
      case 'attractor_snap': {
        // Two attractors located inside cells (1,2) and (3,2)
        const a1 = { x: cx - 0.4, y: cy };
        const a2 = { x: cx + 0.4, y: cy };
        const d1 = (p.x - a1.x) ** 2 + (p.y - a1.y) ** 2;
        const d2 = (p.x - a2.x) ** 2 + (p.y - a2.y) ** 2;
        out = d1 <= d2 ? a1 : a2;
        break;
      }
    }

    return {
      x: Math.max(-0.98, Math.min(0.98, out.x)),
      y: Math.max(-0.98, Math.min(0.98, out.y)),
    };
  }

  /**
   * Physical micro-shifts of the eye/probe by δ = 0.1 in (+x, -x, +y, -y):
   * returns the 4 receptor cell indices observed after each small shift.
   */
  public microShift(p: PlanePoint): number[] {
    const delta = 0.1;
    const clamp = (v: number) => Math.max(-0.98, Math.min(0.98, v));
    const shifted: PlanePoint[] = [
      { x: clamp(p.x + delta), y: p.y },
      { x: clamp(p.x - delta), y: p.y },
      { x: p.x, y: clamp(p.y + delta) },
      { x: p.x, y: clamp(p.y - delta) },
    ];
    return shifted.map((sp) => pointToCell(sp));
  }

  private computeMicroCode(p: PlanePoint, baseCell: number): string {
    return this.microShift(p)
      .map((c) => (c !== baseCell ? '1' : '0'))
      .join('');
  }

  private buildEvent(rawIn: PlanePoint, source: 'passive' | 'mouse' | 'agent'): PlaneEvent {
    this.tickCount++;
    const clampedIn: PlanePoint = {
      x: Math.max(-0.98, Math.min(0.98, rawIn.x)),
      y: Math.max(-0.98, Math.min(0.98, rawIn.y)),
    };
    const out = this.transform(clampedIn);
    const inProj = this.projectToBinaryRetina(clampedIn);
    const outProj = this.projectToBinaryRetina(out);

    const flashBit: 0 | 1 | null = this.config.noiseFlash ? (this.rng.next() < 0.5 ? 0 : 1) : null;

    let neighborSamples: [Uint8Array, Uint8Array][] | undefined;
    if (this.config.allowMotorShift) {
      neighborSamples = this.probeLocalShifts(inProj.cell);
    }

    const inputMicroCode = this.config.superResolution
      ? this.computeMicroCode(clampedIn, inProj.cell)
      : undefined;
    const outputMicroCode = this.config.superResolution
      ? this.computeMicroCode(out, outProj.cell)
      : undefined;

    return {
      tick: this.tickCount,
      source,
      inputBits: inProj.bits,
      outputBits: outProj.bits,
      flashBit,
      neighborSamples,
      inputMicroCode,
      outputMicroCode,
      godsEye: {
        law: this.config.law,
        center: { ...this.center },
        angleRad: this.angleRad,
        input: clampedIn,
        output: out,
        inputCell: inProj.cell,
        outputCell: outProj.cell,
      },
    };
  }

  /**
   * Simulates elementary local motor shifts (±0.4 along x/y) from a cell,
   * producing empirical pairs of adjacent binary retina states.
   */
  public probeLocalShifts(cellIdx: number): [Uint8Array, Uint8Array][] {
    const ix = cellIdx % GRID_SIZE;
    const iy = Math.floor(cellIdx / GRID_SIZE);
    const base = new Uint8Array(RETINA_DIM);
    base[cellIdx] = 1;

    const pairs: [Uint8Array, Uint8Array][] = [];
    const dirs: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of dirs) {
      const nx = ix + dx;
      const ny = iy + dy;
      if (nx >= 0 && nx < GRID_SIZE && ny >= 0 && ny < GRID_SIZE) {
        const nb = new Uint8Array(RETINA_DIM);
        nb[ny * GRID_SIZE + nx] = 1;
        pairs.push([base, nb]);
      }
    }
    return pairs;
  }

  /**
   * Full motor sweep of local shifts across all 25 cells (used when toggling N(x, y) ON).
   */
  public sweepAllNeighbors(): [Uint8Array, Uint8Array][] {
    const all: [Uint8Array, Uint8Array][] = [];
    for (let c = 0; c < RETINA_DIM; c++) {
      all.push(...this.probeLocalShifts(c));
    }
    return all;
  }

  public stepPassive(): PlaneEvent {
    const rawIn: PlanePoint = {
      x: (this.rng.next() * 2 - 1) * 0.96,
      y: (this.rng.next() * 2 - 1) * 0.96,
    };
    return this.buildEvent(rawIn, 'passive');
  }

  public stepMouse(clickPoint: PlanePoint): PlaneEvent {
    return this.buildEvent(clickPoint, 'mouse');
  }

  /**
   * Executes an active probe requested by the agent toward a target receptor pattern's motor center.
   */
  public stepAgentProbe(targetCellIdx: number): PlaneEvent {
    const c = cellToCenter(targetCellIdx);
    // Spread across the cell when offsetCenter or superResolution is active to sample sub-pixel states
    const jitter = this.config.superResolution ? 0.36 : this.config.offsetCenter ? 0.34 : 0.04;
    const pt: PlanePoint = {
      x: c.x + (this.rng.next() - 0.5) * jitter,
      y: c.y + (this.rng.next() - 0.5) * jitter,
    };
    return this.buildEvent(pt, 'agent');
  }
}
