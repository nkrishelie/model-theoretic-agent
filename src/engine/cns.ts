import {
  ClusterInfo,
  CNSObservation,
  DiagramAtom,
  LatentPoint,
  MotorVector,
  ReceptorFrame,
  RelationRegion,
  SubgoalRequest,
} from './types';
import { ACTUATOR_SUBDIM, MOTOR_DIM, RAW_DIM, SeededRNG } from './world';

const LATENT_DIM = 3;
const HIDDEN_DIM = 12;
const BUFFER_MAX = 180;
const BABBLE_TICKS = 14;

interface BufferEntry {
  tick: number;
  slotsRaw: [Float32Array, Float32Array, Float32Array];
  slotsLatent: [[number, number, number], [number, number, number], [number, number, number]];
  symbols: [string, string, string];
  channelFlag: number;
  noiseColor: number | null;
  source: 'passive' | 'active';
}

function tanh(x: number): number {
  if (x > 10) return 1;
  if (x < -10) return -1;
  const e2 = Math.exp(2 * x);
  return (e2 - 1) / (e2 + 1);
}

function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function norm(a: Float32Array): number {
  return Math.sqrt(dot(a, a)) || 1;
}

function cosineSim(a: Float32Array, b: Float32Array): number {
  return dot(a, b) / (norm(a) * norm(b));
}

function distSq(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return s;
}

export class NeuralCNS {
  private rng: SeededRNG;

  // Trainable Autoencoder: RAW_DIM -> HIDDEN_DIM -> LATENT_DIM -> HIDDEN_DIM -> RAW_DIM
  private w1: Float32Array;
  private b1: Float32Array;
  private w2: Float32Array;
  private b2: Float32Array;
  private w3: Float32Array;
  private b3: Float32Array;
  private w4: Float32Array;
  private b4: Float32Array;

  // Trainable Inverse Motor Network: (2 * LATENT_DIM) -> (2 * ACTUATOR_SUBDIM)
  private invW: Float32Array;
  private invB: Float32Array;

  private clusters: ClusterInfo[] = [];
  private relations: Map<string, RelationRegion> = new Map();
  private buffer: BufferEntry[] = [];
  private latentHistory: LatentPoint[] = [];
  private nextClusterId = 0;
  private baseLatentRadius = 0.14;
  private clusterRadii: Map<string, number> = new Map();
  private motorMemory: Map<string, Float32Array> = new Map();
  private tickCount = 0;
  private atomCounter = 0;
  private lastMotorVec: Float32Array | null = null;
  public lastEncoderLoss = 0;
  public lastInvNetLoss = 0;

  constructor(seed = 1337) {
    this.rng = new SeededRNG(seed);
    this.w1 = this.initWeights(RAW_DIM * HIDDEN_DIM, 0.25);
    this.b1 = new Float32Array(HIDDEN_DIM);
    this.w2 = this.initWeights(HIDDEN_DIM * LATENT_DIM, 0.3);
    this.b2 = new Float32Array(LATENT_DIM);
    this.w3 = this.initWeights(LATENT_DIM * HIDDEN_DIM, 0.3);
    this.b3 = new Float32Array(HIDDEN_DIM);
    this.w4 = this.initWeights(HIDDEN_DIM * RAW_DIM, 0.25);
    this.b4 = new Float32Array(RAW_DIM);

    this.invW = this.initWeights(2 * LATENT_DIM * (2 * ACTUATOR_SUBDIM), 0.15);
    this.invB = new Float32Array(2 * ACTUATOR_SUBDIM);
  }

  private initWeights(size: number, scale: number): Float32Array {
    const arr = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      arr[i] = this.rng.nextGaussian() * scale;
    }
    return arr;
  }

  public isBabbling(): boolean {
    return this.tickCount < BABBLE_TICKS;
  }

  public getBabbleProgress(): number {
    return Math.min(1, this.tickCount / BABBLE_TICKS);
  }

  /**
   * Forward pass of Encoder: R^RAW_DIM -> R^LATENT_DIM
   */
  public encode(x: Float32Array): [number, number, number] {
    const h = new Float32Array(HIDDEN_DIM);
    for (let j = 0; j < HIDDEN_DIM; j++) {
      let s = this.b1[j];
      for (let i = 0; i < RAW_DIM; i++) {
        s += x[i] * this.w1[i * HIDDEN_DIM + j];
      }
      h[j] = tanh(s);
    }
    const z: [number, number, number] = [0, 0, 0];
    for (let k = 0; k < LATENT_DIM; k++) {
      let s = this.b2[k];
      for (let j = 0; j < HIDDEN_DIM; j++) {
        s += h[j] * this.w2[j * LATENT_DIM + k];
      }
      z[k] = tanh(s);
    }
    return z;
  }

  /**
   * Online SGD step on the autoencoder for one raw vector.
   */
  private trainEncoderStep(x: Float32Array, lr = 0.02): number {
    const h1 = new Float32Array(HIDDEN_DIM);
    for (let j = 0; j < HIDDEN_DIM; j++) {
      let s = this.b1[j];
      for (let i = 0; i < RAW_DIM; i++) s += x[i] * this.w1[i * HIDDEN_DIM + j];
      h1[j] = tanh(s);
    }
    const z = new Float32Array(LATENT_DIM);
    for (let k = 0; k < LATENT_DIM; k++) {
      let s = this.b2[k];
      for (let j = 0; j < HIDDEN_DIM; j++) s += h1[j] * this.w2[j * LATENT_DIM + k];
      z[k] = tanh(s);
    }
    const h2 = new Float32Array(HIDDEN_DIM);
    for (let j = 0; j < HIDDEN_DIM; j++) {
      let s = this.b3[j];
      for (let k = 0; k < LATENT_DIM; k++) s += z[k] * this.w3[k * HIDDEN_DIM + j];
      h2[j] = tanh(s);
    }
    const out = new Float32Array(RAW_DIM);
    let loss = 0;
    const dOut = new Float32Array(RAW_DIM);
    for (let i = 0; i < RAW_DIM; i++) {
      let s = this.b4[i];
      for (let j = 0; j < HIDDEN_DIM; j++) s += h2[j] * this.w4[j * RAW_DIM + i];
      out[i] = s;
      const err = out[i] - x[i];
      loss += err * err;
      dOut[i] = (2 / RAW_DIM) * err;
    }

    // Backprop through W4, b4
    const dH2 = new Float32Array(HIDDEN_DIM);
    for (let j = 0; j < HIDDEN_DIM; j++) {
      let s = 0;
      for (let i = 0; i < RAW_DIM; i++) {
        s += dOut[i] * this.w4[j * RAW_DIM + i];
        this.w4[j * RAW_DIM + i] -= lr * h2[j] * dOut[i];
      }
      dH2[j] = s * (1 - h2[j] * h2[j]);
    }
    for (let i = 0; i < RAW_DIM; i++) this.b4[i] -= lr * dOut[i];

    // Backprop through W3, b3
    const dZ = new Float32Array(LATENT_DIM);
    for (let k = 0; k < LATENT_DIM; k++) {
      let s = 0;
      for (let j = 0; j < HIDDEN_DIM; j++) {
        s += dH2[j] * this.w3[k * HIDDEN_DIM + j];
        this.w3[k * HIDDEN_DIM + j] -= lr * z[k] * dH2[j];
      }
      dZ[k] = s * (1 - z[k] * z[k]);
    }
    for (let j = 0; j < HIDDEN_DIM; j++) this.b3[j] -= lr * dH2[j];

    // Backprop through W2, b2
    const dH1 = new Float32Array(HIDDEN_DIM);
    for (let j = 0; j < HIDDEN_DIM; j++) {
      let s = 0;
      for (let k = 0; k < LATENT_DIM; k++) {
        s += dZ[k] * this.w2[j * LATENT_DIM + k];
        this.w2[j * LATENT_DIM + k] -= lr * h1[j] * dZ[k];
      }
      dH1[j] = s * (1 - h1[j] * h1[j]);
    }
    for (let k = 0; k < LATENT_DIM; k++) this.b2[k] -= lr * dZ[k];

    // Backprop through W1, b1
    for (let i = 0; i < RAW_DIM; i++) {
      for (let j = 0; j < HIDDEN_DIM; j++) {
        this.w1[i * HIDDEN_DIM + j] -= lr * x[i] * dH1[j];
      }
    }
    for (let j = 0; j < HIDDEN_DIM; j++) this.b1[j] -= lr * dH1[j];

    return loss / RAW_DIM;
  }

  /**
   * Online clustering in latent space R^3: assigns a slot vector to an existing cluster O_k or creates a new one.
   */
  private assignCluster(raw: Float32Array, latent: [number, number, number]): string {
    let bestIdx = -1;
    let bestDist = Infinity;

    for (let i = 0; i < this.clusters.length; i++) {
      const c = this.clusters[i];
      const dx = latent[0] - c.centroidLatent[0];
      const dy = latent[1] - c.centroidLatent[1];
      const dz = latent[2] - c.centroidLatent[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      const best = this.clusters[bestIdx];
      const radius = this.clusterRadii.get(best.symbol) ?? this.baseLatentRadius;
      const rawSim = cosineSim(raw, best.centroidRaw);
      if (bestDist <= radius || (radius <= 0.2 && rawSim >= 0.85)) {
        // Update running centroid
        const alpha = 1 / Math.min(best.count + 1, 25);
        for (let i = 0; i < RAW_DIM; i++) {
          best.centroidRaw[i] = best.centroidRaw[i] * (1 - alpha) + raw[i] * alpha;
        }
        best.centroidLatent = this.encode(best.centroidRaw);
        best.count++;
        return best.symbol;
      }
    }

    // Create new cluster
    const sym = `O${this.nextClusterId++}`;
    this.clusters.push({
      symbol: sym,
      centroidLatent: [...latent],
      centroidRaw: new Float32Array(raw),
      count: 1,
      radius: this.baseLatentRadius,
    });
    return sym;
  }

  /**
   * Trains InvNet(z0, z1) -> u_t[2..9] using the motor vector that produced w_{t+1}.
   */
  private trainInvNet(
    z0: [number, number, number],
    z1: [number, number, number],
    targetMotor: Float32Array,
    lr = 0.08
  ): number {
    const input = [z0[0], z0[1], z0[2], z1[0], z1[1], z1[2]];
    const outDim = 2 * ACTUATOR_SUBDIM;
    const inDim = 2 * LATENT_DIM;
    let loss = 0;

    for (let o = 0; o < outDim; o++) {
      let pred = this.invB[o];
      for (let i = 0; i < inDim; i++) {
        pred += input[i] * this.invW[i * outDim + o];
      }
      const err = pred - targetMotor[2 + o];
      loss += err * err;
      this.invB[o] -= lr * err;
      for (let i = 0; i < inDim; i++) {
        this.invW[i * outDim + o] -= lr * input[i] * err;
      }
    }
    return loss / outDim;
  }

  /**
   * Generates a MotorVector either from motor babbling or from a Demiurge SubgoalRequest.
   */
  public produceMotorCommand(subgoal: SubgoalRequest | null): MotorVector {
    const vec = new Float32Array(MOTOR_DIM);

    if (this.isBabbling() || !subgoal) {
      // Motor babbling: random motor impulse
      vec[0] = 0.0; // compose
      vec[1] = this.rng.next() < 0.5 ? 0.0 : 1.0;
      for (let i = 2; i < MOTOR_DIM; i++) {
        vec[i] = this.rng.nextGaussian() * 0.8;
      }
      this.lastMotorVec = new Float32Array(vec);
      return { vec };
    }

    const c0 = this.clusters.find((c) => c.symbol === subgoal.arg0);
    const c1 = this.clusters.find((c) => c.symbol === subgoal.arg1) ?? c0;

    vec[0] = subgoal.kind === 'solve_double' ? 1.0 : 0.0;
    vec[1] = subgoal.predicate === 'R2' || subgoal.predicate === 'F_mul' ? 1.0 : 0.0;

    if (c0 && c1) {
      const m0 = this.motorMemory.get(c0.symbol);
      const m1 = this.motorMemory.get(c1.symbol);
      const z0 = c0.centroidLatent;
      const z1 = c1.centroidLatent;
      const input = [z0[0], z0[1], z0[2], z1[0], z1[1], z1[2]];
      const outDim = 2 * ACTUATOR_SUBDIM;
      const inDim = 2 * LATENT_DIM;
      for (let o = 0; o < outDim; o++) {
        let pred = this.invB[o];
        for (let i = 0; i < inDim; i++) {
          pred += input[i] * this.invW[i * outDim + o];
        }
        vec[2 + o] = pred;
      }
      if (m0) {
        for (let j = 0; j < ACTUATOR_SUBDIM; j++) vec[2 + j] = m0[j];
      }
      if (m1) {
        for (let j = 0; j < ACTUATOR_SUBDIM; j++) vec[2 + ACTUATOR_SUBDIM + j] = m1[j];
      }
    } else {
      for (let i = 2; i < MOTOR_DIM; i++) {
        vec[i] = this.rng.nextGaussian() * 0.5;
      }
    }

    this.lastMotorVec = new Float32Array(vec);
    return { vec };
  }

  /**
   * Bottom-up processing of a ReceptorFrame into symbolic atoms.
   */
  public observe(frame: ReceptorFrame): CNSObservation {
    this.tickCount++;
    const source: 'passive' | 'active' = frame.isActiveResponse ? 'active' : 'passive';

    if (frame.isMismatch) {
      // Outside target subspace -> no valid object triple, report mismatch
      return {
        tick: frame.tick,
        atoms: [],
        observedSymbols: null,
        isMismatch: true,
        isActiveResponse: frame.isActiveResponse,
        splitEvent: null,
        babblingActive: this.isBabbling(),
      };
    }

    // 1. Train autoencoder online on the 3 slots and encode them
    let lossSum = 0;
    const latents: [[number, number, number], [number, number, number], [number, number, number]] = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let s = 0; s < 3; s++) {
      lossSum += this.trainEncoderStep(frame.slots[s]);
      latents[s] = this.encode(frame.slots[s]);
    }
    this.lastEncoderLoss = lossSum / 3;

    // Re-sync existing cluster latent centroids with updated encoder weights to prevent drift duplicates
    for (const c of this.clusters) {
      c.centroidLatent = this.encode(c.centroidRaw);
    }

    // 2. If we had a motor command (babbling or active), train InvNet on (z0, z1) -> u_t
    if (this.lastMotorVec && frame.isActiveResponse) {
      this.lastInvNetLoss = this.trainInvNet(latents[0], latents[1], this.lastMotorVec);
    }

    // 3. Assign clusters O_k
    const syms: [string, string, string] = [
      this.assignCluster(frame.slots[0], latents[0]),
      this.assignCluster(frame.slots[1], latents[1]),
      this.assignCluster(frame.slots[2], latents[2]),
    ];

    if (this.lastMotorVec && frame.isActiveResponse) {
      if (!this.motorMemory.has(syms[0])) {
        this.motorMemory.set(syms[0], new Float32Array(this.lastMotorVec.subarray(2, 2 + ACTUATOR_SUBDIM)));
      }
      if (!this.motorMemory.has(syms[1])) {
        this.motorMemory.set(
          syms[1],
          new Float32Array(this.lastMotorVec.subarray(2 + ACTUATOR_SUBDIM, 2 + 2 * ACTUATOR_SUBDIM))
        );
      }
    }

    // Record latent points for visualization
    const trueLabels = [frame.godsEye.x, frame.godsEye.y, frame.godsEye.z];
    for (let s = 0; s < 3; s++) {
      this.latentHistory.push({
        id: `pt-${frame.tick}-${s}`,
        tick: frame.tick,
        symbol: syms[s],
        coords: latents[s],
        slotIndex: s as 0 | 1 | 2,
        trueLabel: trueLabels[s],
      });
    }
    if (this.latentHistory.length > 240) {
      this.latentHistory.splice(0, this.latentHistory.length - 240);
    }

    // 4. Push to sensory-motor buffer
    this.buffer.push({
      tick: frame.tick,
      slotsRaw: [
        new Float32Array(frame.slots[0]),
        new Float32Array(frame.slots[1]),
        new Float32Array(frame.slots[2]),
      ],
      slotsLatent: latents,
      symbols: syms,
      channelFlag: frame.channelFlag,
      noiseColor: frame.noiseColor,
      source,
    });
    if (this.buffer.length > BUFFER_MAX) {
      this.buffer.shift();
    }

    // 5. Three-valued relation geometry: emit positive R_m and negative ¬R_n
    const relName = frame.channelFlag === 1 ? 'R2' : 'R1';
    if (!this.relations.has(relName)) {
      this.relations.set(relName, {
        name: relName,
        channelHint: frame.channelFlag,
        centroid: new Float32Array(latents[0]),
        count: 1,
      });
    } else {
      this.relations.get(relName)!.count++;
    }

    const atoms: DiagramAtom[] = [
      {
        id: `a-${++this.atomCounter}`,
        tick: frame.tick,
        predicate: relName,
        args: [...syms],
        negated: false,
        source,
      },
    ];

    // Emit ¬R_other when another relation region is known and clearly distinct from this channel
    for (const [otherName] of this.relations) {
      if (otherName !== relName) {
        atoms.push({
          id: `a-${++this.atomCounter}`,
          tick: frame.tick,
          predicate: otherName,
          args: [...syms],
          negated: true,
          source,
        });
      }
    }

    // Optional physical noise feature ("цвет такта")
    if (frame.noiseColor !== null) {
      atoms.push({
        id: `a-${++this.atomCounter}`,
        tick: frame.tick,
        predicate: frame.noiseColor === 0 ? 'Tag0' : 'Tag1',
        args: [syms[0]],
        negated: false,
        source,
      });
    }

    return {
      tick: frame.tick,
      atoms,
      observedSymbols: syms,
      isMismatch: false,
      isActiveResponse: frame.isActiveResponse,
      splitEvent: null,
      babblingActive: this.isBabbling(),
    };
  }

  /**
   * Top-down SPLIT(Ok) command from Demiurge:
   * Tightens the cluster threshold for Ok, runs 2-means on buffer vectors assigned to Ok,
   * creates a new cluster Ok', and returns the recomputed atoms from the recent buffer.
   */
  public splitCluster(targetSymbol: string): {
    splitEvent: { original: string; left: string; right: string } | null;
    recomputedAtoms: DiagramAtom[];
  } {
    const cluster = this.clusters.find((c) => c.symbol === targetSymbol);
    if (!cluster) return { splitEvent: null, recomputedAtoms: [] };

    // Collect all raw vectors in buffer assigned to targetSymbol
    const vectors: { raw: Float32Array; latent: [number, number, number] }[] = [];
    for (const entry of this.buffer) {
      for (let s = 0; s < 3; s++) {
        if (entry.symbols[s] === targetSymbol) {
          vectors.push({ raw: entry.slotsRaw[s], latent: entry.slotsLatent[s] });
        }
      }
    }

    if (vectors.length < 2) {
      // Even with few vectors, tighten radius so future samples separate
      const prev = this.clusterRadii.get(targetSymbol) ?? this.baseLatentRadius;
      this.clusterRadii.set(targetSymbol, Math.max(0.1, prev * 0.6));
      return { splitEvent: null, recomputedAtoms: [] };
    }

    // 2-means initialization: pick the two farthest vectors in raw space
    let seedA = vectors[0].raw;
    let seedB = vectors[1].raw;
    let maxD = -1;
    for (let i = 0; i < vectors.length; i++) {
      for (let j = i + 1; j < vectors.length; j++) {
        const d = distSq(vectors[i].raw, vectors[j].raw);
        if (d > maxD) {
          maxD = d;
          seedA = vectors[i].raw;
          seedB = vectors[j].raw;
        }
      }
    }

    let centA = new Float32Array(seedA);
    let centB = new Float32Array(seedB);
    let latA: [number, number, number] = [...vectors[0].latent];
    let latB: [number, number, number] = [...vectors[1].latent];

    // 4 iterations of 2-means
    for (let iter = 0; iter < 4; iter++) {
      const sumA = new Float32Array(RAW_DIM);
      const sumB = new Float32Array(RAW_DIM);
      const lSumA = [0, 0, 0];
      const lSumB = [0, 0, 0];
      let cntA = 0;
      let cntB = 0;

      for (const v of vectors) {
        if (cosineSim(v.raw, centA) >= cosineSim(v.raw, centB)) {
          for (let i = 0; i < RAW_DIM; i++) sumA[i] += v.raw[i];
          lSumA[0] += v.latent[0];
          lSumA[1] += v.latent[1];
          lSumA[2] += v.latent[2];
          cntA++;
        } else {
          for (let i = 0; i < RAW_DIM; i++) sumB[i] += v.raw[i];
          lSumB[0] += v.latent[0];
          lSumB[1] += v.latent[1];
          lSumB[2] += v.latent[2];
          cntB++;
        }
      }

      if (cntA > 0) {
        for (let i = 0; i < RAW_DIM; i++) centA[i] = sumA[i] / cntA;
        latA = [lSumA[0] / cntA, lSumA[1] / cntA, lSumA[2] / cntA];
      }
      if (cntB > 0) {
        for (let i = 0; i < RAW_DIM; i++) centB[i] = sumB[i] / cntB;
        latB = [lSumB[0] / cntB, lSumB[1] / cntB, lSumB[2] / cntB];
      }
    }

    // Update targetSymbol with centA and create new cluster for centB
    const newSym = `O${this.nextClusterId++}`;
    cluster.centroidRaw = centA;
    cluster.centroidLatent = latA;

    const newRadius = Math.max(0.12, (this.clusterRadii.get(targetSymbol) ?? this.baseLatentRadius) * 0.55);
    this.clusterRadii.set(targetSymbol, newRadius);
    this.clusterRadii.set(newSym, newRadius);
    cluster.radius = newRadius;

    this.clusters.push({
      symbol: newSym,
      centroidLatent: latB,
      centroidRaw: centB,
      count: Math.max(1, Math.floor(vectors.length / 2)),
      radius: newRadius,
    });

    // Re-label buffer entries and recompute recent atoms
    const recomputedAtoms: DiagramAtom[] = [];
    for (const entry of this.buffer) {
      let changed = false;
      for (let s = 0; s < 3; s++) {
        if (entry.symbols[s] === targetSymbol) {
          const simA = cosineSim(entry.slotsRaw[s], centA);
          const simB = cosineSim(entry.slotsRaw[s], centB);
          if (simB > simA) {
            entry.symbols[s] = newSym;
            changed = true;
          }
        }
      }
      if (changed) {
        const relName = entry.channelFlag === 1 ? 'R2' : 'R1';
        recomputedAtoms.push({
          id: `a-${++this.atomCounter}`,
          tick: entry.tick,
          predicate: relName,
          args: [...entry.symbols],
          negated: false,
          source: entry.source,
        });
      }
    }

    return {
      splitEvent: { original: targetSymbol, left: targetSymbol, right: newSym },
      recomputedAtoms,
    };
  }

  public setMergeThreshold(latentRadius: number): void {
    this.baseLatentRadius = latentRadius;
  }

  public getClusters(): ClusterInfo[] {
    return this.clusters.map((c) => ({ ...c }));
  }

  public getLatentHistory(): LatentPoint[] {
    return this.latentHistory;
  }

  public getRelations(): RelationRegion[] {
    return Array.from(this.relations.values());
  }
}
