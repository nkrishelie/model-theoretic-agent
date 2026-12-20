import { AxiomSchema, AxiomStatus, TheoryAxiomState } from './types';

export interface RCFPointPair {
  prev: [number, number];
  next: [number, number];
}

export interface RCFSynthesisResult {
  axioms: TheoryAxiomState[];
  discoveredFocus?: { x: number; y: number };
  extraSignatureSymbols: string[];
  hasConfirmedLaw: boolean;
  allRefuted: boolean;
}

/**
 * Symmetric Jacobi eigensolver for small matrices (n <= 8).
 * Returns eigenvalues sorted ascending and matching column eigenvectors.
 */
function jacobiEigenAsc(mat: Float64Array, n: number): { values: number[]; vectors: Float64Array[] } {
  const a = new Float64Array(mat);
  const v = new Float64Array(n * n);
  for (let i = 0; i < n; i++) v[i * n + i] = 1;

  for (let sweep = 0; sweep < 60; sweep++) {
    let maxOff = 0;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p * n + q];
        const absApq = Math.abs(apq);
        if (absApq > maxOff) maxOff = absApq;
        if (absApq < 1e-13) continue;
        const app = a[p * n + p];
        const aqq = a[q * n + q];
        const tau = (aqq - app) / (2 * apq);
        const t =
          tau >= 0
            ? 1 / (tau + Math.sqrt(1 + tau * tau))
            : -1 / (-tau + Math.sqrt(1 + tau * tau));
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
    if (maxOff < 1e-11) break;
  }

  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[i * n + i] - a[j * n + j]);
  const values = order.map((i) => a[i * n + i]);
  const vectors = order.map((col) => {
    const vec = new Float64Array(n);
    for (let r = 0; r < n; r++) vec[r] = v[r * n + col];
    return vec;
  });
  return { values, vectors };
}

/**
 * Gaussian elimination with partial pivoting for small linear systems A x = b.
 */
function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) return null;
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const pv = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= pv;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

function fitLeastSquares(X: number[][], y: number[], ridge = 1e-10): number[] | null {
  const m = X[0].length;
  const XtX = Array.from({ length: m }, () => new Array<number>(m).fill(0));
  const Xty = new Array<number>(m).fill(0);
  for (let i = 0; i < X.length; i++) {
    const row = X[i];
    for (let j = 0; j < m; j++) {
      Xty[j] += row[j] * y[i];
      for (let k = j; k < m; k++) {
        XtX[j][k] += row[j] * row[k];
      }
    }
  }
  for (let j = 0; j < m; j++) {
    XtX[j][j] += ridge;
    for (let k = 0; k < j; k++) XtX[j][k] = XtX[k][j];
  }
  return solveLinear(XtX, Xty);
}

function fmtNum(v: number, digits = 2): string {
  const snapped = Math.round(v * 2) / 2;
  const clean = Math.abs(v - snapped) < 1e-3 ? snapped : v;
  if (Math.abs(clean) < 1e-4) return '0';
  return Number.isInteger(clean) ? String(clean) : clean.toFixed(digits);
}

function formatPolyTerms(terms: { coeff: number; sym: string; latex: string }[]): {
  plain: string;
  latex: string;
} {
  const pParts: string[] = [];
  const lParts: string[] = [];
  for (const t of terms) {
    if (Math.abs(t.coeff) < 5e-3) continue;
    const neg = t.coeff < 0;
    const mag = Math.abs(t.coeff);
    const magStr = Math.abs(mag - 1) < 5e-3 && t.sym !== '' ? '' : fmtNum(mag);
    const signP = pParts.length === 0 ? (neg ? '-' : '') : neg ? ' − ' : ' + ';
    const signL = lParts.length === 0 ? (neg ? '-' : '') : neg ? ' - ' : ' + ';
    pParts.push(`${signP}${magStr}${t.sym}`);
    lParts.push(`${signL}${magStr}${t.latex}`);
  }
  if (pParts.length === 0) return { plain: '0', latex: '0' };
  return { plain: pParts.join(''), latex: lParts.join('') };
}

function makeAxiom(
  schema: AxiomSchema,
  trials: number,
  refuted: boolean,
  confirmTarget: number,
  witness?: string
): TheoryAxiomState {
  const status: AxiomStatus = refuted
    ? 'refuted'
    : trials >= confirmTarget
    ? 'confirmed_practice'
    : trials > 0
    ? 'testing'
    : 'waiting_data';
  return {
    schema,
    status,
    trials,
    confirmTarget,
    confidence: refuted || trials <= 0 ? 0 : Math.min(0.99, 1 - 1 / (trials + 1)),
    witness,
  };
}

/**
 * Blind continuous RCF (Real Closed Field) & Linear Invariant Synthesizer.
 * Uses strict train / out-of-sample split so random ("от балды") points are
 * ALWAYS refuted on unseen points instead of overfitting!
 */
export function synthesizeRCF(pairs: RCFPointPair[], confirmTarget = 6): RCFSynthesisResult {
  const axioms: TheoryAxiomState[] = [];
  const extraSignatureSymbols: string[] = [];
  const pushSig = (...syms: string[]) => {
    for (const s of syms) {
      if (!extraSignatureSymbols.includes(s)) extraSignatureSymbols.push(s);
    }
  };
  if (pairs.length < 6) {
    return { axioms, extraSignatureSymbols, hasConfirmedLaw: false, allRefuted: false };
  }

  // Collect ordered trajectory points (prev of each pair + last next)
  const pts: [number, number][] = pairs.map((p) => p.prev);
  pts.push(pairs[pairs.length - 1].next);

  // Deduplicate only exact duplicates for point-cloud fitting
  const uniqPts: [number, number][] = [];
  const seenKey = new Set<string>();
  for (const [x, y] of pts) {
    const key = `${x.toFixed(6)},${y.toFixed(6)}`;
    if (!seenKey.has(key)) {
      seenKey.add(key);
      uniqPts.push([x, y]);
    }
  }

  // Centroid & scale over all points seen so far
  let mx = 0;
  let my = 0;
  for (const [x, y] of pts) {
    mx += x;
    my += y;
  }
  mx /= pts.length;
  my /= pts.length;

  let varSum = 0;
  for (const [x, y] of pts) {
    varSum += (x - mx) ** 2 + (y - my) ** 2;
  }
  const scale = Math.max(1e-6, Math.sqrt(varSum / Math.max(1, pts.length)));

  // Strict train / out-of-sample split
  const nPairs = pairs.length;
  const nTrain = Math.max(5, Math.min(14, Math.floor(nPairs * 0.55)));
  const trainPairs = pairs.slice(0, nTrain);
  const testPairs = pairs.slice(nTrain);
  const trainPts = uniqPts.slice(0, Math.min(uniqPts.length, Math.max(6, Math.floor(uniqPts.length * 0.55))));
  const testPts = uniqPts.slice(trainPts.length);

  // ---------- 1. Linear Manifold: α x + β y + γ = 0 ----------
  let lineSurvived = false;
  if (trainPts.length >= 2) {
    let tmx = 0;
    let tmy = 0;
    for (const [x, y] of trainPts) {
      tmx += x;
      tmy += y;
    }
    tmx /= trainPts.length;
    tmy /= trainPts.length;
    const cov = new Float64Array(4);
    for (const [x, y] of trainPts) {
      const dx = x - tmx;
      const dy = y - tmy;
      cov[0] += dx * dx;
      cov[1] += dx * dy;
      cov[2] += dx * dy;
      cov[3] += dy * dy;
    }
    const eig = jacobiEigenAsc(cov, 2);
    let nx = eig.vectors[0][0];
    let ny = eig.vectors[0][1];
    if (nx < 0 || (Math.abs(nx) < 1e-6 && ny < 0)) {
      nx = -nx;
      ny = -ny;
    }
    const nc = -(nx * tmx + ny * tmy);
    let badPt: string | undefined;
    for (const [x, y] of [...trainPts, ...testPts]) {
      const err = Math.abs(nx * x + ny * y + nc) / scale;
      if (err > 0.02) {
        badPt = `(${x.toFixed(2)}, ${y.toFixed(2)})`;
        break;
      }
    }
    const fmt = formatPolyTerms([
      { coeff: nx, sym: 'x', latex: 'x' },
      { coeff: ny, sym: 'y', latex: 'y' },
      { coeff: nc, sym: '', latex: '' },
    ]);
    lineSurvived = !badPt;
    const lineSchema: AxiomSchema = {
      id: 'synth_lin_manifold',
      kind: 'unary_transition',
      formula: `∀t  (${fmt.plain} = 0)`,
      latex: `\\forall t\\;\\bigl(${fmt.latex} = 0\\bigr)`,
      descRu: 'Линейный инвариант носителя (траектория лежит на одной прямой).',
      descEn: 'Linear carrier invariant (trajectory lies on a single line).',
      registryLawRu: 'Прямолинейное движение по инерции',
      registryLawEn: 'Rectilinear motion',
      registryAnchorId: 'reg_line',
    };
    axioms.push(makeAxiom(lineSchema, testPts.length, Boolean(badPt), confirmTarget, badPt));
  }

  // ---------- 2. Affine Step Dynamics: p_{t+1} = A p_t + b ----------
  if (trainPairs.length >= 4 && testPairs.length >= 1) {
    const X = trainPairs.map((p) => [p.prev[0], p.prev[1], 1]);
    const yx = trainPairs.map((p) => p.next[0]);
    const yy = trainPairs.map((p) => p.next[1]);
    const cx = fitLeastSquares(X, yx, 1e-9);
    const cy = fitLeastSquares(X, yy, 1e-9);
    if (cx && cy) {
      let maxRelErr = 0;
      let badPair: string | undefined;
      for (const p of testPairs) {
        const px = cx[0] * p.prev[0] + cx[1] * p.prev[1] + cx[2];
        const py = cy[0] * p.prev[0] + cy[1] * p.prev[1] + cy[2];
        const rel = Math.hypot(px - p.next[0], py - p.next[1]) / scale;
        if (rel > maxRelErr) maxRelErr = rel;
        if (rel > 0.025 && !badPair) {
          badPair = `err=${(rel * 100).toFixed(1)}% @ (${p.next[0].toFixed(2)}, ${p.next[1].toFixed(2)})`;
        }
      }
      const affSchema: AxiomSchema = {
        id: 'synth_lin_affine_step',
        kind: 'unary_transition',
        formula: `∀t  (p_{t+1} = A·p_t + b)`,
        latex: `\\forall t\\;\\begin{pmatrix}x_{t+1}\\\\y_{t+1}\\end{pmatrix} = \\begin{pmatrix}${fmtNum(cx[0])} & ${fmtNum(cx[1])}\\\\${fmtNum(cy[0])} & ${fmtNum(cy[1])}\\end{pmatrix}\\begin{pmatrix}x_t\\\\y_t\\end{pmatrix} + \\begin{pmatrix}${fmtNum(cx[2])}\\\\${fmtNum(cy[2])}\\end{pmatrix}`,
        descRu: 'Линейный (аффинный) закон перехода с постоянной матрицей шага.',
        descEn: 'Affine step dynamics with constant transition matrix.',
      };
      const isPureTranslation =
        Math.abs(cx[0] - 1) < 0.02 &&
        Math.abs(cx[1]) < 0.02 &&
        Math.abs(cy[0]) < 0.02 &&
        Math.abs(cy[1] - 1) < 0.02;
      axioms.push({
        ...makeAxiom(
          affSchema,
          badPair ? 0 : testPairs.length,
          Boolean(badPair),
          confirmTarget,
          badPair ?? `max err=${(maxRelErr * 100).toFixed(2)}%`
        ),
        synthMeta: { kind: 'rcf_affine', isPureTranslation },
      });
    }
  }

  // ---------- 3. Quadratic Algebraic Curve / Conic (Kepler's 1st Law) ----------
  let conicConfirmed = false;
  if (!lineSurvived && trainPts.length >= 6 && testPts.length >= 1) {
    // Normalize train points for rock-solid conditioning
    let tmx = 0;
    let tmy = 0;
    for (const [x, y] of trainPts) {
      tmx += x;
      tmy += y;
    }
    tmx /= trainPts.length;
    tmy /= trainPts.length;
    let tVar = 0;
    for (const [x, y] of trainPts) tVar += (x - tmx) ** 2 + (y - tmy) ** 2;
    const tScale = Math.max(1e-6, Math.sqrt(tVar / trainPts.length));

    const S = new Float64Array(36);
    for (const [x, y] of trainPts) {
      const u = (x - tmx) / tScale;
      const v = (y - tmy) / tScale;
      const row = [u * u, u * v, v * v, u, v, 1];
      for (let i = 0; i < 6; i++) {
        for (let j = i; j < 6; j++) {
          S[i * 6 + j] += row[i] * row[j];
        }
      }
    }
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < i; j++) S[i * 6 + j] = S[j * 6 + i];
    }

    const eig = jacobiEigenAsc(S, 6);
    const q = eig.vectors[0]; // [a, b, c, d, e, f] in normalized (u, v)

    // Un-normalize back to original (x, y)
    const s1 = 1 / tScale;
    const s2 = s1 * s1;
    let A = q[0] * s2;
    let B = q[1] * s2;
    let C = q[2] * s2;
    let D = -2 * q[0] * tmx * s2 - q[1] * tmy * s2 + q[3] * s1;
    let E = -2 * q[2] * tmy * s2 - q[1] * tmx * s2 + q[4] * s1;
    let F =
      q[0] * tmx * tmx * s2 +
      q[1] * tmx * tmy * s2 +
      q[2] * tmy * tmy * s2 -
      q[3] * tmx * s1 -
      q[4] * tmy * s1 +
      q[5];

    const maxCoeff = Math.max(Math.abs(A), Math.abs(B), Math.abs(C), Math.abs(D), Math.abs(E), Math.abs(F), 1e-12);
    // Make leading quadratic term positive for canonical presentation
    const lead = Math.abs(A) > 1e-6 ? A : Math.abs(C) > 1e-6 ? C : B;
    const signFlip = lead < 0 ? -1 : 1;
    A = (A / maxCoeff) * signFlip;
    B = (B / maxCoeff) * signFlip;
    C = (C / maxCoeff) * signFlip;
    D = (D / maxCoeff) * signFlip;
    E = (E / maxCoeff) * signFlip;
    F = (F / maxCoeff) * signFlip;

    // Sampson geometric error validation on BOTH train and unseen out-of-sample points
    let maxSampson = 0;
    let badPt: string | undefined;
    for (const [x, y] of [...trainPts, ...testPts]) {
      const val = A * x * x + B * x * y + C * y * y + D * x + E * y + F;
      const gx = 2 * A * x + B * y + D;
      const gy = B * x + 2 * C * y + E;
      const gradNorm = Math.hypot(gx, gy);
      const sampson = Math.abs(val) / (gradNorm * scale + 1e-12);
      if (sampson > maxSampson) maxSampson = sampson;
      if (sampson > 0.025 && !badPt) {
        badPt = `(${x.toFixed(2)}, ${y.toFixed(2)}) [err=${(sampson * 100).toFixed(1)}%]`;
      }
    }

    const disc = B * B - 4 * A * C;
    const conicKindRu =
      disc < -1e-3
        ? 'Замкнутая квадратичная кривая (эллиптический инвариант, B²−4AC < 0).'
        : Math.abs(disc) <= 1e-3
        ? 'Параболическая квадратичная кривая (B²−4AC ≈ 0).'
        : 'Гиперболическая квадратичная кривая (B²−4AC > 0).';
    const conicKindEn =
      disc < -1e-3
        ? 'Closed quadratic curve (elliptic invariant, B²−4AC < 0).'
        : Math.abs(disc) <= 1e-3
        ? 'Parabolic quadratic curve (B²−4AC ≈ 0).'
        : 'Hyperbolic quadratic curve (B²−4AC > 0).';
    const conicRegRu =
      disc < -1e-3
        ? '1-й закон Кеплера (закон эллипсов)'
        : Math.abs(disc) <= 1e-3
        ? 'Параболическая траектория'
        : 'Гиперболический инвариант (СТО / рассеяние)';
    const conicRegEn =
      disc < -1e-3
        ? 'Kepler 1st law (law of ellipses)'
        : Math.abs(disc) <= 1e-3
        ? 'Parabolic trajectory'
        : 'Hyperbolic invariant (SR / scattering)';

    const fmt = formatPolyTerms([
      { coeff: A, sym: 'x²', latex: 'x^{2}' },
      { coeff: B, sym: 'xy', latex: 'xy' },
      { coeff: C, sym: 'y²', latex: 'y^{2}' },
      { coeff: D, sym: 'x', latex: 'x' },
      { coeff: E, sym: 'y', latex: 'y' },
      { coeff: F, sym: '', latex: '' },
    ]);

    const conicSchema: AxiomSchema = {
      id: 'synth_rcf_conic',
      kind: 'unary_transition',
      formula: `∀t  (${fmt.plain} = 0)`,
      latex: `\\forall t\\;\\bigl(${fmt.latex} = 0\\bigr)`,
      descRu: conicKindRu,
      descEn: conicKindEn,
      registryLawRu: conicRegRu,
      registryLawEn: conicRegEn,
      registryAnchorId: disc < -1e-3 ? 'reg_kepler_1' : Math.abs(disc) <= 1e-3 ? 'reg_parabola' : 'reg_hyperbola',
    };
    const conicState = makeAxiom(
      conicSchema,
      badPt ? 0 : testPts.length,
      Boolean(badPt),
      confirmTarget,
      badPt ?? `Δ=${disc.toFixed(3)}, err=${(maxSampson * 100).toFixed(2)}%`
    );
    if (conicState.status === 'confirmed_practice') conicConfirmed = true;
    axioms.push(conicState);
  }

  // ---------- 4. Equal-Area Sectorial Conservation & Focus (Kepler's 2nd Law) ----------
  let discoveredFocus: { x: number; y: number } | undefined;
  if (trainPairs.length >= 5 && testPairs.length >= 1) {
    // (x - fx)(y' - fy) - (y - fy)(x' - fx) = twoS
    // => fx * (y' - y) + fy * (x - x') + twoS = x * y' - y * x'
    const X = trainPairs.map((p) => [p.next[1] - p.prev[1], p.prev[0] - p.next[0], 1]);
    const rhs = trainPairs.map((p) => p.prev[0] * p.next[1] - p.prev[1] * p.next[0]);
    const sol = fitLeastSquares(X, rhs, 1e-10);
    if (sol) {
      const [fx, fy, twoS] = sol;
      const nonDeg =
        Math.abs(twoS) > 0.002 * scale * scale &&
        Math.hypot(fx - mx, fy - my) < 5 * scale;
      if (nonDeg) {
        let maxDev = 0;
        let badStep: string | undefined;
        for (const p of [...trainPairs, ...testPairs]) {
          const area2 =
            (p.prev[0] - fx) * (p.next[1] - fy) -
            (p.prev[1] - fy) * (p.next[0] - fx);
          const dev = Math.abs(area2 - twoS) / Math.abs(twoS);
          if (dev > maxDev) maxDev = dev;
          if (dev > 0.035 && !badStep) {
            badStep = `ΔS=${(dev * 100).toFixed(1)}% @ (${p.next[0].toFixed(2)}, ${p.next[1].toFixed(2)})`;
          }
        }
        const areaSchema: AxiomSchema = {
          id: 'synth_rcf_equal_areas',
          kind: 'unary_transition',
          formula: `∃c_focus=(${fx.toFixed(2)}, ${fy.toFixed(2)}) ∀t  ((p_t − c) × (p_{t+1} − c) = ${twoS.toFixed(3)})`,
          latex: `\\exists c_{\\mathrm{focus}}=(${fx.toFixed(2)}, ${fy.toFixed(2)})\\,\\forall t\\;\\bigl((p_t - c_{\\mathrm{focus}}) \\times (p_{t+1} - c_{\\mathrm{focus}}) = ${twoS.toFixed(3)}\\bigr)`,
          descRu: 'Постоянное кососимметричное произведение шага относительно неподвижной точки c_focus.',
          descEn: 'Constant skew-symmetric step area around fixed point c_focus.',
          registryLawRu: '2-й закон Кеплера (закон равных площадей)',
          registryLawEn: 'Kepler 2nd law (equal areas)',
          registryAnchorId: 'reg_kepler_2',
        };
        if (!badStep) {
          discoveredFocus = { x: fx, y: fy };
        }
        axioms.push(
          makeAxiom(
            areaSchema,
            badStep ? 0 : testPairs.length,
            Boolean(badStep),
            confirmTarget,
            badStep ?? `c_focus=(${fx.toFixed(3)}, ${fy.toFixed(3)}), err=${(maxDev * 100).toFixed(2)}%`
          )
        );
      }
    }
  }

  // ---------- 5. Explicit Polynomial Function y = P_d(x) (d = 1, 2, 3) ----------
  let polyConfirmed = false;
  const distinctX = new Set(trainPts.map((p) => p[0].toFixed(4))).size;
  if (!lineSurvived && distinctX >= 5 && testPts.length >= 1) {
    // Check if data looks functional (each x maps to ~single y)
    let isFunc = true;
    const byX = new Map<string, number>();
    for (const [x, y] of uniqPts) {
      const k = x.toFixed(4);
      const prevY = byX.get(k);
      if (prevY !== undefined && Math.abs(prevY - y) > 0.02 * scale) {
        isFunc = false;
        break;
      }
      byX.set(k, y);
    }

    if (isFunc) {
      const xScale = Math.max(
        1e-6,
        ...uniqPts.map(([x]) => Math.abs(x))
      );
      for (const deg of [1, 2, 3]) {
        if (trainPts.length < deg + 2) continue;
        const X = trainPts.map(([x]) => {
          const u = x / xScale;
          return Array.from({ length: deg + 1 }, (_, p) => u ** p);
        });
        const yVec = trainPts.map(([, y]) => y);
        const wScaled = fitLeastSquares(X, yVec, 1e-12);
        if (!wScaled) continue;
        const coeffs = wScaled.map((w, p) => w / xScale ** p);
        let maxTestErr = 0;
        let ok = true;
        for (const [x, y] of [...trainPts, ...testPts]) {
          let pred = 0;
          for (let p = 0; p <= deg; p++) pred += coeffs[p] * x ** p;
          const rel = Math.abs(pred - y) / scale;
          if (rel > maxTestErr) maxTestErr = rel;
          if (rel > 0.015) {
            ok = false;
            break;
          }
        }
        if (ok) {
          const terms: { coeff: number; sym: string; latex: string }[] = [];
          for (let p = deg; p >= 0; p--) {
            terms.push({
              coeff: coeffs[p],
              sym: p === 0 ? '' : p === 1 ? 'x' : `x^${p}`,
              latex: p === 0 ? '' : p === 1 ? 'x' : `x^{${p}}`,
            });
          }
          const fmt = formatPolyTerms(terms);
          const polySchema: AxiomSchema = {
            id: 'synth_rcf_poly_fn',
            kind: 'unary_transition',
            formula: `∀t  (y_t = ${fmt.plain})`,
            latex: `\\forall t\\;\\bigl(y_t = ${fmt.latex}\\bigr)`,
            descRu: `Синтезирована явная полиномиальная зависимость степени ${deg} в RCF.`,
            descEn: `Synthesized explicit degree-${deg} polynomial law in RCF.`,
            registryLawRu: deg === 2 ? 'Баллистическая парабола Галилея' : 'Полиномиальная кинематика',
            registryLawEn: deg === 2 ? 'Galilean ballistic parabola' : 'Polynomial kinematics',
            registryAnchorId: deg === 2 ? 'reg_parabola' : 'reg_line',
          };
          const polyState: TheoryAxiomState = {
            ...makeAxiom(
              polySchema,
              testPts.length,
              false,
              confirmTarget,
              `deg=${deg}, err=${(maxTestErr * 100).toFixed(2)}%`
            ),
            synthMeta: { kind: 'rcf_poly', deg },
          };
          if (polyState.status === 'confirmed_practice') polyConfirmed = true;
          axioms.push(polyState);
          break;
        }
      }
    }
  }

  // ---------- 6. Tier Σ_{RCF,4}: Rational & Quartic Algebraic Curves ----------
  let rationalConfirmed = false;
  let quarticConfirmed = false;

  if (!lineSurvived && !conicConfirmed && !polyConfirmed) {
    // 6a. Rational curve y * Q_3(x) + P_3(x) = 0 in normalized (u, v)
    if (trainPts.length >= 14 && testPts.length >= 8) {
      let tmx = 0;
      let tmy = 0;
      for (const [x, y] of trainPts) {
        tmx += x;
        tmy += y;
      }
      tmx /= trainPts.length;
      tmy /= trainPts.length;
      let tVar = 0;
      for (const [x, y] of trainPts) tVar += (x - tmx) ** 2 + (y - tmy) ** 2;
      const tScale = Math.max(1e-6, Math.sqrt(tVar / trainPts.length));

      const S = new Float64Array(64);
      for (const [x, y] of trainPts) {
        const u = (x - tmx) / tScale;
        const v = (y - tmy) / tScale;
        const u2 = u * u;
        const u3 = u2 * u;
        const row = [u3 * v, u2 * v, u * v, v, u3, u2, u, 1];
        for (let i = 0; i < 8; i++) {
          for (let j = i; j < 8; j++) S[i * 8 + j] += row[i] * row[j];
        }
      }
      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < i; j++) S[i * 8 + j] = S[j * 8 + i];
      }
      const eig = jacobiEigenAsc(S, 8);
      const q = eig.vectors[0];
      if (Math.hypot(q[0], q[1], q[4]) > 0.05) {
        let maxSamp = 0;
        let badPt: string | undefined;
        for (const [x, y] of [...trainPts, ...testPts]) {
          const u = (x - tmx) / tScale;
          const v = (y - tmy) / tScale;
          const u2 = u * u;
          const u3 = u2 * u;
          const val = q[0] * u3 * v + q[1] * u2 * v + q[2] * u * v + q[3] * v + q[4] * u3 + q[5] * u2 + q[6] * u + q[7];
          const gu = 3 * q[0] * u2 * v + 2 * q[1] * u * v + q[2] * v + 3 * q[4] * u2 + 2 * q[5] * u + q[6];
          const gv = q[0] * u3 + q[1] * u2 + q[2] * u + q[3];
          const samp = Math.abs(val) / (Math.hypot(gu, gv) + 1e-12);
          if (samp > maxSamp) maxSamp = samp;
          if (samp > 0.012 && !badPt) {
            badPt = `(${x.toFixed(2)}, ${y.toFixed(2)}) [err=${(samp * 100).toFixed(1)}%]`;
          }
        }
        if (!badPt) {
          // Exact binomial expansion back to original (x, y)
          const inv = 1 / tScale;
          const yCoeffs = [0, 0, 0, 0]; // x^0..x^3 multiplying y
          const xCoeffs = [0, 0, 0, 0]; // x^0..x^3
          const addScaledShift = (target: number[], coeff: number, deg: number) => {
            if (deg === 0) {
              target[0] += coeff;
            } else if (deg === 1) {
              target[1] += coeff * inv;
              target[0] += coeff * (-tmx * inv);
            } else if (deg === 2) {
              target[2] += coeff * inv * inv;
              target[1] += coeff * (-2 * tmx * inv * inv);
              target[0] += coeff * (tmx * tmx * inv * inv);
            } else if (deg === 3) {
              const i3 = inv * inv * inv;
              target[3] += coeff * i3;
              target[2] += coeff * (-3 * tmx * i3);
              target[1] += coeff * (3 * tmx * tmx * i3);
              target[0] += coeff * (-tmx * tmx * tmx * i3);
            }
          };
          addScaledShift(yCoeffs, q[0] * inv, 3);
          addScaledShift(yCoeffs, q[1] * inv, 2);
          addScaledShift(yCoeffs, q[2] * inv, 1);
          addScaledShift(yCoeffs, q[3] * inv, 0);
          // Account for -tmy * inv * Q_3(u) inside P_3(u)
          addScaledShift(xCoeffs, q[4] - tmy * inv * q[0], 3);
          addScaledShift(xCoeffs, q[5] - tmy * inv * q[1], 2);
          addScaledShift(xCoeffs, q[6] - tmy * inv * q[2], 1);
          addScaledShift(xCoeffs, q[7] - tmy * inv * q[3], 0);
          const normMax = Math.max(...yCoeffs.map(Math.abs), ...xCoeffs.map(Math.abs), 1e-12);
          const flip = (yCoeffs[3] || yCoeffs[2] || xCoeffs[3] || 1) < 0 ? -1 : 1;
          for (let d = 0; d < 4; d++) {
            yCoeffs[d] = (yCoeffs[d] / normMax) * flip;
            xCoeffs[d] = (xCoeffs[d] / normMax) * flip;
          }
          const fmt = formatPolyTerms([
            { coeff: yCoeffs[3], sym: 'x³y', latex: 'x^{3}y' },
            { coeff: yCoeffs[2], sym: 'x²y', latex: 'x^{2}y' },
            { coeff: yCoeffs[1], sym: 'xy', latex: 'xy' },
            { coeff: yCoeffs[0], sym: 'y', latex: 'y' },
            { coeff: xCoeffs[3], sym: 'x³', latex: 'x^{3}' },
            { coeff: xCoeffs[2], sym: 'x²', latex: 'x^{2}' },
            { coeff: xCoeffs[1], sym: 'x', latex: 'x' },
            { coeff: xCoeffs[0], sym: '', latex: '' },
          ]);
          const ratSchema: AxiomSchema = {
            id: 'synth_rcf_rational',
            kind: 'unary_transition',
            formula: `∀t  (${fmt.plain} = 0)`,
            latex: `\\forall t\\;\\bigl(${fmt.latex} = 0\\bigr)`,
            descRu: 'Рациональная алгебраическая связь y·Q₃(x) + P₃(x) = 0 в Σ_{RCF,4}.',
            descEn: 'Rational algebraic relation y·Q₃(x) + P₃(x) = 0 in Σ_{RCF,4}.',
            registryLawRu: 'Дробно-рациональное уравнение состояния (тип Ван-дер-Ваальса)',
            registryLawEn: 'Rational equation of state (van der Waals type)',
            registryAnchorId: 'reg_vdw',
          };
          rationalConfirmed = true;
          axioms.push(
            makeAxiom(
              ratSchema,
              testPts.length,
              false,
              confirmTarget,
              `deg=4 (rat), err=${(maxSamp * 100).toFixed(2)}%`
            )
          );
        } else {
          const ratSchema: AxiomSchema = {
            id: 'synth_rcf_rational',
            kind: 'unary_transition',
            formula: '∀t  (y·Q₃(x) + P₃(x) = 0)',
            latex: '\\forall t\\;\\bigl(y\\cdot Q_3(x) + P_3(x) = 0\\bigr)',
            descRu: 'Рациональный инвариант y·Q₃(x) + P₃(x) = 0 (расширение Σ_{RCF,4}).',
            descEn: 'Rational invariant y·Q₃(x) + P₃(x) = 0 (Σ_{RCF,4} expansion).',
          };
          axioms.push(makeAxiom(ratSchema, 0, true, confirmTarget, badPt));
        }
      }
    }

    // 6b. Symmetric quartic / biquadratic curve: a x²y² + b x⁴ + c y⁴ + d x² + e xy + f y² + g = 0
    if (!rationalConfirmed && trainPts.length >= 12 && testPts.length >= 6) {
      const s0 = Math.max(1e-6, ...pts.map(([x, y]) => Math.hypot(x, y)));
      const S = new Float64Array(49);
      for (const [x, y] of trainPts) {
        const u = x / s0;
        const v = y / s0;
        const u2 = u * u;
        const v2 = v * v;
        const row = [u2 * v2, u2 * u2, v2 * v2, u2, u * v, v2, 1];
        for (let i = 0; i < 7; i++) {
          for (let j = i; j < 7; j++) S[i * 7 + j] += row[i] * row[j];
        }
      }
      for (let i = 0; i < 7; i++) {
        for (let j = 0; j < i; j++) S[i * 7 + j] = S[j * 7 + i];
      }
      const eig = jacobiEigenAsc(S, 7);
      const q = eig.vectors[0];
      if (Math.hypot(q[0], q[1], q[2]) > 0.05) {
        let maxSamp = 0;
        let badPt: string | undefined;
        for (const [x, y] of [...trainPts, ...testPts]) {
          const u = x / s0;
          const v = y / s0;
          const u2 = u * u;
          const v2 = v * v;
          const val = q[0] * u2 * v2 + q[1] * u2 * u2 + q[2] * v2 * v2 + q[3] * u2 + q[4] * u * v + q[5] * v2 + q[6];
          const gu = 2 * q[0] * u * v2 + 4 * q[1] * u * u2 + 2 * q[3] * u + q[4] * v;
          const gv = 2 * q[0] * u2 * v + 4 * q[2] * v * v2 + q[4] * u + 2 * q[5] * v;
          const samp = Math.abs(val) / (Math.hypot(gu, gv) + 1e-12);
          if (samp > maxSamp) maxSamp = samp;
          if (samp > 0.012 && !badPt) {
            badPt = `(${x.toFixed(2)}, ${y.toFixed(2)}) [err=${(samp * 100).toFixed(1)}%]`;
          }
        }
        if (!badPt) {
          const s2 = s0 * s0;
          const s4 = s2 * s2;
          const rawC = [q[0] / s4, q[1] / s4, q[2] / s4, q[3] / s2, q[4] / s2, q[5] / s2, q[6]];
          const normMax = Math.max(...rawC.map(Math.abs), 1e-12);
          const leadIdx = rawC.slice(0, 3).findIndex((v) => Math.abs(v) > 1e-4);
          const flip = rawC[leadIdx >= 0 ? leadIdx : 0] < 0 ? -1 : 1;
          const c = rawC.map((v) => (v / normMax) * flip);
          const fmt = formatPolyTerms([
            { coeff: c[0], sym: 'x²y²', latex: 'x^{2}y^{2}' },
            { coeff: c[1], sym: 'x⁴', latex: 'x^{4}' },
            { coeff: c[2], sym: 'y⁴', latex: 'y^{4}' },
            { coeff: c[3], sym: 'x²', latex: 'x^{2}' },
            { coeff: c[4], sym: 'xy', latex: 'xy' },
            { coeff: c[5], sym: 'y²', latex: 'y^{2}' },
            { coeff: c[6], sym: '', latex: '' },
          ]);
          const qSchema: AxiomSchema = {
            id: 'synth_rcf_quartic',
            kind: 'unary_transition',
            formula: `∀t  (${fmt.plain} = 0)`,
            latex: `\\forall t\\;\\bigl(${fmt.latex} = 0\\bigr)`,
            descRu: 'Биквадратный алгебраический инвариант степени 4 (расширение Σ_{RCF,4}, out-of-sample).',
            descEn: 'Symmetric quartic algebraic invariant of degree 4 (Σ_{RCF,4} expansion, out-of-sample).',
            registryLawRu: 'Линия тока степени 4 (вихрь Кирхгофа — Раута)',
            registryLawEn: 'Degree-4 quartic streamline (Kirchhoff-Routh vortex)',
            registryAnchorId: 'reg_quartic_stream',
          };
          quarticConfirmed = true;
          axioms.push(
            makeAxiom(
              qSchema,
              testPts.length,
              false,
              confirmTarget,
              `deg=4 (sym), err=${(maxSamp * 100).toFixed(2)}%`
            )
          );
        } else {
          const qSchema: AxiomSchema = {
            id: 'synth_rcf_quartic',
            kind: 'unary_transition',
            formula: '∀t  (a·x²y² + b·x⁴ + c·y⁴ + d·x² + e·xy + f·y² + g = 0)',
            latex: '\\forall t\\;\\bigl(a x^2 y^2 + b x^4 + c y^4 + d x^2 + e xy + f y^2 + g = 0\\bigr)',
            descRu: 'Биквадратный инвариант степени 4 (расширение Σ_{RCF,4}).',
            descEn: 'Symmetric quartic invariant of degree 4 (Σ_{RCF,4} expansion).',
          };
          axioms.push(makeAxiom(qSchema, 0, true, confirmTarget, badPt));
        }
      }
    }
  }

  // ---------- 7. Tier Σ_jet = Σ_RCF ∪ {Δ}: Discrete 1-Jet Operator ----------
  if (trainPairs.length >= 8 && testPairs.length >= 4) {
    // 7a. Constant kinetic step speed |Δp_t| = v₀
    const steps = pairs.map((p) => Math.hypot(p.next[0] - p.prev[0], p.next[1] - p.prev[1]));
    const trSteps = steps.slice(0, trainPairs.length);
    const v0 = trSteps.reduce((a, b) => a + b, 0) / trSteps.length;
    if (v0 > 1e-3) {
      let maxDev = 0;
      let badIdx = -1;
      for (let i = 0; i < steps.length; i++) {
        const dev = Math.abs(steps[i] - v0) / v0;
        if (dev > maxDev) maxDev = dev;
        if (dev > 0.025 && badIdx === -1) badIdx = i;
      }
      const speedSchema: AxiomSchema = {
        id: 'synth_jet_speed',
        kind: 'unary_transition',
        formula: `∀t  (|Δp_t|² = ${(v0 * v0).toFixed(3)})`,
        latex: `\\forall t\\;\\bigl(\\|\\Delta p_t\\|^2 = ${(v0 * v0).toFixed(3)}\\bigr)`,
        descRu: 'Инвариантность нормы первой разности ‖Δp_t‖² = const в 1-джете Σ_jet.',
        descEn: 'Invariance of first-difference norm ‖Δp_t‖² = const in 1-jet Σ_jet.',
        registryLawRu: 'Сохранение кинетической энергии (магнитный дрейф Лоренца)',
        registryLawEn: 'Kinetic energy conservation (Lorentz magnetic drift)',
        registryAnchorId: 'reg_jet_speed',
      };
      if (badIdx === -1) {
        pushSig('Δ');
        axioms.push(
          makeAxiom(
            speedSchema,
            testPairs.length,
            false,
            confirmTarget,
            `|Δp|=${v0.toFixed(3)}, dev=${(maxDev * 100).toFixed(2)}%`
          )
        );
      } else {
        axioms.push(
          makeAxiom(
            speedSchema,
            0,
            true,
            confirmTarget,
            `dev=${(maxDev * 100).toFixed(1)}% @ t=${badIdx}`
          )
        );
      }
    }

    // 7b. Canonical 1-jet momentum integral: Δv_i = P_2(x, y) (central difference)
    if (!lineSurvived && !conicConfirmed && !polyConfirmed && pts.length >= 18) {
      const triples: { x: number; y: number; vx: number; vy: number }[] = [];
      for (let t = 1; t < pts.length - 1; t++) {
        triples.push({
          x: pts[t][0],
          y: pts[t][1],
          vx: (pts[t + 1][0] - pts[t - 1][0]) / 2,
          vy: (pts[t + 1][1] - pts[t - 1][1]) / 2,
        });
      }
      const nTrT = Math.max(10, Math.floor(triples.length * 0.55));
      const trT = triples.slice(0, nTrT);
      const teT = triples.slice(nTrT);
      if (teT.length >= 6) {
        const vScale = Math.max(
          1e-6,
          Math.sqrt(triples.reduce((s, t) => s + t.vx * t.vx + t.vy * t.vy, 0) / triples.length)
        );
        const X = trT.map((t) => [1, t.x, t.y, t.x * t.x, t.y * t.y]);
        const candidates: { axis: 'x' | 'y'; vals: number[] }[] = [
          { axis: 'y', vals: triples.map((t) => t.vy) },
          { axis: 'x', vals: triples.map((t) => t.vx) },
        ];
        for (const cand of candidates) {
          const meanV = cand.vals.reduce((a, b) => a + b, 0) / cand.vals.length;
          const stdV = Math.sqrt(
            cand.vals.reduce((a, b) => a + (b - meanV) ** 2, 0) / cand.vals.length
          );
          if (stdV / vScale < 0.15) continue;
          const w = fitLeastSquares(X, cand.vals.slice(0, nTrT), 1e-10);
          if (!w) continue;
          let maxErr = 0;
          let ok = true;
          for (let i = 0; i < triples.length; i++) {
            const t = triples[i];
            const pred = w[0] + w[1] * t.x + w[2] * t.y + w[3] * t.x * t.x + w[4] * t.y * t.y;
            const err = Math.abs(pred - cand.vals[i]) / vScale;
            if (err > maxErr) maxErr = err;
            if (err > 0.025) {
              ok = false;
              break;
            }
          }
          if (ok) {
            const fmt = formatPolyTerms([
              { coeff: w[3], sym: 'x²', latex: 'x^{2}' },
              { coeff: w[4], sym: 'y²', latex: 'y^{2}' },
              { coeff: w[1], sym: 'x', latex: 'x' },
              { coeff: w[2], sym: 'y', latex: 'y' },
              { coeff: w[0], sym: '', latex: '' },
            ]);
            const vSym = cand.axis === 'y' ? 'Δy' : 'Δx';
            const nSchema: AxiomSchema = {
              id: 'synth_jet_noether',
              kind: 'unary_transition',
              formula: `∀t  (${vSym}_t = ${fmt.plain})`,
              latex: `\\forall t\\;\\bigl(${vSym}_t = ${fmt.latex}\\bigr)`,
              descRu: 'Сохраняющийся канонический импульс в 1-джете Σ_jet = Σ_RCF ∪ {Δ} (проверено out-of-sample).',
              descEn: 'Conserved canonical momentum integral in 1-jet Σ_jet = Σ_RCF ∪ {Δ} (verified out-of-sample).',
              registryLawRu: 'Обобщенный канонический импульс Нетер',
              registryLawEn: 'Noether canonical momentum',
              registryAnchorId: 'reg_jet_noether',
            };
            pushSig('Δ');
            axioms.push(
              makeAxiom(
                nSchema,
                teT.length,
                false,
                confirmTarget,
                `err=${(maxErr * 100).toFixed(2)}%`
              )
            );
            break;
          }
        }
      }
    }
  }

  // ---------- 8. Tier Σ_an = Σ_RCF ∪ {cos, sin}: O-Minimal Restricted Trig ----------
  if (
    !lineSurvived &&
    !conicConfirmed &&
    !polyConfirmed &&
    !rationalConfirmed &&
    !quarticConfirmed &&
    trainPts.length >= 12 &&
    testPts.length >= 6
  ) {
    const S = new Float64Array(25);
    for (const [x, y] of trainPts) {
      const row = [x * x, y * y, Math.cos(x), Math.sin(x), 1];
      for (let i = 0; i < 5; i++) {
        for (let j = i; j < 5; j++) S[i * 5 + j] += row[i] * row[j];
      }
    }
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < i; j++) S[i * 5 + j] = S[j * 5 + i];
    }
    const eig = jacobiEigenAsc(S, 5);
    const q = eig.vectors[0];
    if (Math.hypot(q[2], q[3]) > 0.05) {
      let maxSamp = 0;
      let badPt: string | undefined;
      for (const [x, y] of [...trainPts, ...testPts]) {
        const val = q[0] * x * x + q[1] * y * y + q[2] * Math.cos(x) + q[3] * Math.sin(x) + q[4];
        const gx = 2 * q[0] * x - q[2] * Math.sin(x) + q[3] * Math.cos(x);
        const gy = 2 * q[1] * y;
        const samp = Math.abs(val) / (Math.hypot(gx, gy) * scale + 1e-12);
        if (samp > maxSamp) maxSamp = samp;
        if (samp > 0.012 && !badPt) {
          badPt = `(${x.toFixed(2)}, ${y.toFixed(2)}) [err=${(samp * 100).toFixed(1)}%]`;
        }
      }
      if (!badPt) {
        const normRef = Math.abs(q[1]) > 0.05 ? 2 * q[1] : Math.max(...Array.from(q, Math.abs), 1e-12);
        const c = Array.from(q, (v) => v / normRef);
        const fmt = formatPolyTerms([
          { coeff: c[1], sym: 'y²', latex: 'y^{2}' },
          { coeff: c[0], sym: 'x²', latex: 'x^{2}' },
          { coeff: c[2], sym: 'cos(x)', latex: '\\cos(x)' },
          { coeff: c[3], sym: 'sin(x)', latex: '\\sin(x)' },
          { coeff: c[4], sym: '', latex: '' },
        ]);
        const trigSchema: AxiomSchema = {
          id: 'synth_omin_trig',
          kind: 'unary_transition',
          formula: `∀t  (${fmt.plain} = 0)`,
          latex: `\\forall t\\;\\bigl(${fmt.latex} = 0\\bigr)`,
          descRu: 'Тригонометрический инвариант в o-минимальном расширении Σ_an = Σ_RCF ∪ {cos, sin}.',
          descEn: 'Trigonometric invariant in o-minimal expansion Σ_an = Σ_RCF ∪ {cos, sin}.',
          registryLawRu: 'Интеграл энергии нелинейного маятника',
          registryLawEn: 'Nonlinear pendulum energy integral',
          registryAnchorId: 'reg_pendulum_trig',
        };
        pushSig('cos', 'sin');
        axioms.push(
          makeAxiom(
            trigSchema,
            testPts.length,
            false,
            confirmTarget,
            `err=${(maxSamp * 100).toFixed(2)}%`
          )
        );
      } else {
        const trigSchema: AxiomSchema = {
          id: 'synth_omin_trig',
          kind: 'unary_transition',
          formula: '∀t  (a·x² + b·y² + c·cos(x) + d·sin(x) + e = 0)',
          latex: '\\forall t\\;\\bigl(a x^2 + b y^2 + c\\cos(x) + d\\sin(x) + e = 0\\bigr)',
          descRu: 'Тригонометрический инвариант в o-минимальном расширении Σ_an = Σ_RCF ∪ {cos, sin}.',
          descEn: 'Trigonometric invariant in o-minimal expansion Σ_an = Σ_RCF ∪ {cos, sin}.',
          registryLawRu: 'Интеграл энергии нелинейного маятника',
          registryLawEn: 'Nonlinear pendulum energy integral',
          registryAnchorId: 'reg_pendulum_trig',
        };
        axioms.push(makeAxiom(trigSchema, 0, true, confirmTarget, badPt));
      }
    }
  }

  const hasConfirmedLaw = axioms.some((a) => a.status === 'confirmed_practice');
  const allRefuted = axioms.length > 0 && axioms.every((a) => a.status === 'refuted');

  return { axioms, discoveredFocus, extraSignatureSymbols, hasConfirmedLaw, allRefuted };
}
