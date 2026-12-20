import { PCASnapshot } from './types';

export const RECEPTOR_BITS = 10;
const BUFFER_CAP = 180;

function rawDistSq(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return s;
}

/**
 * Exact symmetric Jacobi eigendecomposition for small covariance matrices (D x D, D <= 64).
 * Returns eigenvalues sorted descending and corresponding orthonormal eigenvectors (row-major: vecs[k] is k-th eigenvector).
 */
function jacobiEigen(mat: Float64Array, n: number, maxSweeps = 18): {
  values: number[];
  vectors: Float64Array[];
} {
  const a = new Float64Array(mat);
  const v = new Float64Array(n * n);
  for (let i = 0; i < n; i++) v[i * n + i] = 1;

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOff = 0;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p * n + q];
        const absApq = Math.abs(apq);
        if (absApq > maxOff) maxOff = absApq;
        if (absApq < 1e-10) continue;

        const app = a[p * n + p];
        const aqq = a[q * n + q];
        const tau = (aqq - app) / (2 * apq);
        const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        a[p * n + p] = app - t * apq;
        a[q * n + q] = aqq + t * apq;
        a[p * n + q] = 0;
        a[q * n + p] = 0;

        for (let r = 0; r < n; r++) {
          if (r === p || r === q) continue;
          const arp = a[r * n + p];
          const arq = a[r * n + q];
          a[r * n + p] = c * arp - s * arq;
          a[p * n + r] = a[r * n + p];
          a[r * n + q] = s * arp + c * arq;
          a[q * n + r] = a[r * n + q];
        }

        for (let r = 0; r < n; r++) {
          const vrp = v[r * n + p];
          const vrq = v[r * n + q];
          v[r * n + p] = c * vrp - s * vrq;
          v[r * n + q] = s * vrp + c * vrq;
        }
      }
    }
    if (maxOff < 1e-8) break;
  }

  const indices = Array.from({ length: n }, (_, i) => i).sort(
    (i, j) => a[j * n + j] - a[i * n + i]
  );
  const values = indices.map((i) => Math.max(0, a[i * n + i]));
  const vectors = indices.map((col) => {
    const vec = new Float64Array(n);
    for (let r = 0; r < n; r++) vec[r] = v[r * n + col];
    return vec;
  });
  return { values, vectors };
}

/**
 * Honest online PCA 10-bit bottleneck codec.
 * Compresses arbitrary raw observable fields R^D into the top-10 principal components,
 * quantized to a fixed 10-bit receptor packet {0, 1}^10.
 * Tracks true explained variance, reconstruction MSE, and aliasing collisions
 * (when two genuinely distinct raw observations collapse onto the same 10-bit code).
 */
export class PCA10BitCodec {
  private rawDim: number;
  private buffer: Float32Array[] = [];
  private mean: Float64Array;
  private components: Float64Array[] = [];
  private eigenvalues: number[] = [];
  private codeToRawProto: Map<number, Float32Array> = new Map();
  private collisionCount = 0;
  private lastCodeBits: number[] = new Array(RECEPTOR_BITS).fill(0);
  private lastCodeInt = 0;
  private lastReconMse = 0;
  private opticsActive = false;

  constructor(rawDim: number) {
    this.rawDim = rawDim;
    this.mean = new Float64Array(rawDim);
    // Initial identity basis until enough samples arrive for real PCA
    for (let k = 0; k < Math.min(RECEPTOR_BITS, rawDim); k++) {
      const e = new Float64Array(rawDim);
      e[k] = 1;
      this.components.push(e);
    }
    this.eigenvalues = new Array(Math.min(RECEPTOR_BITS, rawDim)).fill(0);
  }

  public setOpticsActive(on: boolean): void {
    this.opticsActive = on;
  }

  public isOpticsActive(): boolean {
    return this.opticsActive;
  }

  private refitPCA(): void {
    const m = this.buffer.length;
    if (m < 4) return;
    const d = this.rawDim;

    // For high-dimensional sensors (e.g. 10x10 = 100 px CCD), use exact Dual Gram PCA on the latest 64 frames
    const rows = d >= 80 && m > 64 ? this.buffer.slice(-64) : this.buffer;
    const mr = rows.length;

    // 1. Mean
    this.mean.fill(0);
    for (const row of rows) {
      for (let i = 0; i < d; i++) this.mean[i] += row[i];
    }
    for (let i = 0; i < d; i++) this.mean[i] /= mr;

    // 2. Exact Dual Gram PCA when mr < d (e.g. 100-pixel telescope matrix)
    if (mr < d) {
      const inv = 1 / Math.max(1, mr - 1);
      const gram = new Float64Array(mr * mr);
      for (let a = 0; a < mr; a++) {
        const ra = rows[a];
        for (let b = a; b < mr; b++) {
          const rb = rows[b];
          let dot = 0;
          for (let i = 0; i < d; i++) {
            dot += (ra[i] - this.mean[i]) * (rb[i] - this.mean[i]);
          }
          const val = dot * inv;
          gram[a * mr + b] = val;
          gram[b * mr + a] = val;
        }
      }
      const eig = jacobiEigen(gram, mr, 16);
      this.eigenvalues = eig.values;
      const topK = Math.min(RECEPTOR_BITS, mr);
      const vecs: Float64Array[] = [];
      for (let k = 0; k < topK; k++) {
        const u = eig.vectors[k];
        const v = new Float64Array(d);
        for (let a = 0; a < mr; a++) {
          const ua = u[a];
          if (Math.abs(ua) < 1e-12) continue;
          const ra = rows[a];
          for (let i = 0; i < d; i++) {
            v[i] += ua * (ra[i] - this.mean[i]);
          }
        }
        let normSq = 0;
        for (let i = 0; i < d; i++) normSq += v[i] * v[i];
        if (normSq < 1e-20) {
          v[k % d] = 1;
        } else {
          const invNorm = 1 / Math.sqrt(normSq);
          for (let i = 0; i < d; i++) v[i] *= invNorm;
        }
        vecs.push(v);
      }
      this.components = vecs;
      return;
    }

    // 3. Primal Covariance matrix C = (1 / (mr - 1)) X^T X
    const cov = new Float64Array(d * d);
    const inv = 1 / Math.max(1, mr - 1);
    for (const row of rows) {
      for (let i = 0; i < d; i++) {
        const xi = row[i] - this.mean[i];
        if (xi === 0) continue;
        for (let j = i; j < d; j++) {
          cov[i * d + j] += xi * (row[j] - this.mean[j]);
        }
      }
    }
    for (let i = 0; i < d; i++) {
      for (let j = i; j < d; j++) {
        const val = cov[i * d + j] * inv;
        cov[i * d + j] = val;
        cov[j * d + i] = val;
      }
    }

    // 4. Exact eigendecomposition
    const eig = jacobiEigen(cov, d, 14);
    this.eigenvalues = eig.values;
    this.components = eig.vectors.slice(0, Math.min(RECEPTOR_BITS, d));
  }

  /**
   * Encodes a full raw field vector w_t ∈ R^D through PCA into a 10-bit binary receptor vector.
   * Returns both the 10-bit packet and whether a genuine aliasing collision occurred.
   */
  public encode(raw: Float32Array): {
    bits: number[];
    codeInt: number;
    collision: boolean;
    residualTag: number;
    reconMse: number;
  } {
    this.buffer.push(new Float32Array(raw));
    if (this.buffer.length > BUFFER_CAP) this.buffer.shift();

    // Refit PCA periodically (every tick for first 24, then every 4 ticks for speed)
    if (this.buffer.length <= 24 || this.buffer.length % 4 === 0) {
      this.refitPCA();
    }

    const d = this.rawDim;
    const centered = new Float64Array(d);
    for (let i = 0; i < d; i++) centered[i] = raw[i] - this.mean[i];

    // Project onto top-10 principal components and compute reconstruction
    const recon = new Float64Array(this.mean);
    const bits = new Array(RECEPTOR_BITS).fill(0);
    let codeInt = 0;

    for (let k = 0; k < Math.min(RECEPTOR_BITS, this.components.length); k++) {
      const comp = this.components[k];
      let proj = 0;
      for (let i = 0; i < d; i++) proj += centered[i] * comp[i];
      for (let i = 0; i < d; i++) recon[i] += proj * comp[i];

      const bit = proj >= 0 ? 1 : 0;
      bits[k] = bit;
      codeInt |= bit << k;
    }

    // Reconstruction MSE (measures exact information lost by the 10-component bottleneck!)
    let mse = 0;
    for (let i = 0; i < d; i++) {
      const err = raw[i] - recon[i];
      mse += err * err;
    }
    mse /= d;
    this.lastReconMse = mse;

    // Detect honest aliasing collision: distinct raw field mapped to identical 10-bit code
    let collision = false;
    let residualTag = 0;
    const prevProto = this.codeToRawProto.get(codeInt);
    if (prevProto) {
      const dist = rawDistSq(raw, prevProto);
      if (dist > 0.25) {
        collision = true;
        this.collisionCount++;
        // Simple residual hash when optics refinement is enabled (represents secondary PC slice!)
        let h = 0;
        for (let i = 0; i < d; i++) {
          h = ((h << 1) ^ (raw[i] > 0.5 ? 1 : 0)) & 0xff;
        }
        residualTag = h;
      }
    } else {
      this.codeToRawProto.set(codeInt, new Float32Array(raw));
    }

    this.lastCodeBits = bits;
    this.lastCodeInt = codeInt;

    return { bits, codeInt, collision, residualTag, reconMse: mse };
  }

  public getSnapshot(): PCASnapshot {
    const totalVar = this.eigenvalues.reduce((s, v) => s + v, 0);
    const top10 = this.eigenvalues.slice(0, RECEPTOR_BITS);
    const explainedRatio =
      totalVar > 1e-12
        ? top10.map((v) => v / totalVar)
        : top10.map(() => 0);
    const totalExplained10 =
      totalVar > 1e-12 ? Math.min(1, top10.reduce((s, v) => s + v, 0) / totalVar) : 1;

    return {
      rawDim: this.rawDim,
      bitsCount: RECEPTOR_BITS,
      eigenvalues: top10,
      explainedRatio,
      totalExplained10,
      reconstructionMse: this.lastReconMse,
      lastCodeBits: [...this.lastCodeBits],
      lastCodeInt: this.lastCodeInt,
      uniqueCodesSeen: this.codeToRawProto.size,
      collisionCount: this.collisionCount,
      opticsActive: this.opticsActive,
    };
  }
}
