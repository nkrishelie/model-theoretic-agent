import { AxiomSchema, AxiomStatus, TheoryAxiomState } from './types';

function addInTable(tbl: Map<string, string>, a: string, b: string): string | undefined {
  return tbl.get(`${a},${b}`) ?? tbl.get(`${b},${a}`);
}

function evalMultiple(tbl: Map<string, string>, base: string, k: number): string | undefined {
  if (k <= 0) return undefined;
  if (k === 1) return base;
  // Sequential left-fold
  let cur: string | undefined = base;
  for (let i = 1; i < k && cur !== undefined; i++) {
    cur = addInTable(tbl, cur, base);
  }
  if (cur !== undefined) return cur;
  // Fallback: balanced split (e.g. 4x = 2x + 2x, 5x = 2x + 3x)
  for (let left = Math.floor(k / 2); left >= 1; left--) {
    const right = k - left;
    const lv = evalMultiple(tbl, base, left);
    const rv = evalMultiple(tbl, base, right);
    if (lv !== undefined && rv !== undefined) {
      const s = addInTable(tbl, lv, rv);
      if (s !== undefined) return s;
    }
  }
  return undefined;
}

function evalLinear(
  tbl: Map<string, string>,
  base: string | null,
  k: number,
  unit: string,
  m: number
): string | undefined {
  const kx = k > 0 && base ? evalMultiple(tbl, base, k) : undefined;
  const mc = m > 0 ? evalMultiple(tbl, unit, m) : undefined;
  if (k > 0 && m > 0) {
    if (kx === undefined || mc === undefined) return undefined;
    return addInTable(tbl, kx, mc);
  }
  if (k > 0) return kx;
  if (m > 0) return mc;
  return undefined;
}

function formatAffine(k: number, varName: string, m: number): { plain: string; latex: string } {
  const partsPlain: string[] = [];
  const partsLatex: string[] = [];

  if (k === 1) {
    partsPlain.push(varName);
    partsLatex.push(varName);
  } else if (k === 2) {
    partsPlain.push(`${varName} ⊕ ${varName}`);
    partsLatex.push(`${varName} \\oplus ${varName}`);
  } else if (k === 3) {
    partsPlain.push(`${varName} ⊕ ${varName} ⊕ ${varName}`);
    partsLatex.push(`${varName} \\oplus ${varName} \\oplus ${varName}`);
  } else if (k > 3) {
    partsPlain.push(`${k}${varName}`);
    partsLatex.push(`${k}${varName}`);
  }

  if (m === 1) {
    partsPlain.push('c₁');
    partsLatex.push('c_1');
  } else if (m === 2) {
    partsPlain.push('c₁ ⊕ c₁');
    partsLatex.push('c_1 \\oplus c_1');
  } else if (m > 2) {
    partsPlain.push(`${m}c₁`);
    partsLatex.push(`${m}c_1`);
  }

  if (partsPlain.length === 0) return { plain: '?', latex: '?' };
  return {
    plain: partsPlain.join(' ⊕ '),
    latex: partsLatex.join(' \\oplus '),
  };
}

interface CandidateFit {
  k: number;
  m: number;
  hits: number;
  contradictions: number;
  sampleWitness?: string;
}

function makeAxiomState(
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
 * Blind discrete term synthesizer over {f, ⊕, c₁}.
 * Contains NO hardcoded coefficients (no "3x + 1", no "5x + 1", etc.).
 * Searches Tier 1 (global affine f(x) = k·x ⊕ m·c₁) and Tier 2 (modulo-2 definable
 * split E₂(x) ≡ ∃y (y⊕y=x) vs O₂(x) ≡ x=c₁ ∨ ∃y (y⊕y⊕c₁=x)), tracking exact
 * hypothesis elimination (e.g. 48 → 5 → 1).
 */
export function synthesizeDiscreteFunctionLaw(
  unaryMap: Map<string, string>,
  binTable: Map<string, string>,
  c1Sym: string | null,
  confirmTarget = 10
): TheoryAxiomState[] {
  if (!c1Sym || unaryMap.size < 4 || binTable.size < 6) return [];

  // Build candidate grids ordered by term complexity (k + m)
  const affineGrid: [number, number][] = [];
  for (let k = 0; k <= 6; k++) {
    for (let m = 0; m <= 6; m++) {
      if (k === 0 && m === 0) continue;
      affineGrid.push([k, m]);
    }
  }
  affineGrid.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) || a[0] - b[0]);

  const evenGrid: [number, number][] = [];
  for (let k = 1; k <= 4; k++) {
    for (let m = 0; m <= 4; m++) {
      evenGrid.push([k, m]);
    }
  }
  evenGrid.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) || a[0] - b[0]);

  // Compute definable modulo-2 parity split E₂(x) vs O₂(x) once so both Tier 1 & Tier 2 use it
  const halfOf = new Map<string, string>();
  for (const [k, sum] of binTable) {
    const [a, b] = k.split(',');
    if (a === b) halfOf.set(sum, a);
  }
  const oddSet = new Set<string>([c1Sym]);
  for (const evenX of halfOf.keys()) {
    const oddX = addInTable(binTable, evenX, c1Sym);
    if (oddX) oddSet.add(oddX);
  }

  // ---------- TIER 1: Global affine law f(x) = k·x ⊕ m·c₁ ----------
  const globalFits: CandidateFit[] = [];
  for (const [k, m] of affineGrid) {
    let hits = 0;
    let evenHits = 0;
    let oddHits = 0;
    let contradictions = 0;
    for (const [x, fx] of unaryMap) {
      const pred = evalLinear(binTable, x, k, c1Sym, m);
      if (pred === undefined) {
        // In a positive additive semigroup (no zero), k*(2y) + m*c1 >= 2y > y
        const y = halfOf.get(x);
        if (y !== undefined && fx === y && k >= 1) contradictions++;
        continue;
      }
      if (pred === fx) {
        hits++;
        if (halfOf.has(x)) evenHits++;
        else if (oddSet.has(x)) oddHits++;
      } else {
        contradictions++;
      }
    }
    if (contradictions === 0 && hits >= 2 && evenHits >= 1 && oddHits >= 1) {
      globalFits.push({ k, m, hits, contradictions });
    }
  }

  // Sort survivors by highest verified hits, then simplest (k + m)
  globalFits.sort((a, b) => b.hits - a.hits || a.k + a.m - (b.k + b.m));
  if (globalFits.length > 0 && globalFits[0].hits >= 2) {
    const best = globalFits[0];
    const fmt = formatAffine(best.k, 'x', best.m);
    // Require unique survivor for confirmation (if several terms tie on small data, keep testing)
    const uniqueSurvivor = globalFits.filter((g) => g.hits === best.hits).length === 1;
    const effTrials = uniqueSurvivor ? best.hits : Math.min(best.hits, confirmTarget - 1);
    const schema: AxiomSchema = {
      id: 'synth_global_affine',
      kind: 'unary_and_binary',
      formula: `∀x  (f(x) = ${fmt.plain})`,
      latex: `\\forall x\\;\\bigl(f(x) = ${fmt.latex}\\bigr)`,
      descRu: `Синтезирован единый аффинный закон (отсев ${affineGrid.length} → ${globalFits.length} канд.).`,
      descEn: `Synthesized global affine law (eliminated ${affineGrid.length} → ${globalFits.length} candidates).`,
    };
    return [
      {
        ...makeAxiomState(
          schema,
          effTrials,
          false,
          confirmTarget,
          `k=${best.k}, m=${best.m}, проверено ${best.hits}`
        ),
        synthMeta: { kind: 'global_affine', k: best.k, m: best.m },
      },
    ];
  }

  // ---------- TIER 2: Definable modulo-2 split E₂(x) vs O₂(x) ----------
  const evenObs: [string, string][] = []; // [y, f(2y)]
  const oddObs: [string, string][] = []; // [x, f(x)]
  for (const [x, fx] of unaryMap) {
    const y = halfOf.get(x);
    if (y !== undefined) evenObs.push([y, fx]);
    else if (oddSet.has(x)) oddObs.push([x, fx]);
  }

  if (evenObs.length === 0 || oddObs.length === 0) return [];

  const evenFits: CandidateFit[] = [];
  for (const [k, m] of evenGrid) {
    let hits = 0;
    let contradictions = 0;
    for (const [y, fx] of evenObs) {
      const pred = evalLinear(binTable, y, k, c1Sym, m);
      if (pred === undefined) continue;
      if (pred === fx) hits++;
      else contradictions++;
    }
    if (contradictions === 0 && hits >= 1) {
      evenFits.push({ k, m, hits, contradictions });
    }
  }
  evenFits.sort((a, b) => b.hits - a.hits || a.k + a.m - (b.k + b.m));

  const oddFits: CandidateFit[] = [];
  for (const [k, m] of affineGrid) {
    let hits = 0;
    let contradictions = 0;
    for (const [x, fx] of oddObs) {
      const pred = evalLinear(binTable, x, k, c1Sym, m);
      if (pred === undefined) continue;
      if (pred === fx) hits++;
      else contradictions++;
    }
    if (contradictions === 0 && hits >= 1) {
      oddFits.push({ k, m, hits, contradictions });
    }
  }
  oddFits.sort((a, b) => b.hits - a.hits || a.k + a.m - (b.k + b.m));

  if (evenFits.length > 0 && oddFits.length > 0) {
    const bestE = evenFits[0];
    const bestO = oddFits[0];
    const evenFmt = formatAffine(bestE.k, 'y', bestE.m);
    const oddFmt = formatAffine(bestO.k, 'x', bestO.m);
    const totalHits = bestE.hits + bestO.hits;
    const bothUnique =
      evenFits.filter((e) => e.hits >= Math.min(2, bestE.hits)).length === 1 &&
      oddFits.filter((o) => o.hits >= Math.min(2, bestO.hits)).length === 1;
    // Allow confirmation when both branches are uniquely pinned down and >= confirmTarget checks hold
    const effTrials = bothUnique && bestO.hits >= 2 ? totalHits : Math.min(totalHits, confirmTarget - 1);

    const schema: AxiomSchema = {
      id: 'synth_piecewise_mod2',
      kind: 'unary_and_binary',
      formula: `∀x [(∃y (y⊕y=x ∧ f(x)=${evenFmt.plain})) ∨ ((x=c₁ ∨ ∃y (y⊕y⊕c₁=x)) ∧ f(x)=${oddFmt.plain})]`,
      latex: `\\begin{aligned}\\forall x\\,\\Bigl[\\;&\\bigl(\\exists y\\,(y \\oplus y = x \\land f(x) = ${evenFmt.latex})\\bigr) \\\\ \\lor\\;&\\bigl((x = c_1 \\lor \\exists y\\,(y \\oplus y \\oplus c_1 = x)) \\land f(x) = ${oddFmt.latex}\\bigr)\\Bigr]\\end{aligned}`,
      descRu: `Синтезирован кусочно-линейный закон (четн.: ${evenGrid.length}→${evenFits.length}, нечетн.: ${affineGrid.length}→${oddFits.length} канд.).`,
      descEn: `Synthesized piecewise-linear law (even: ${evenGrid.length}→${evenFits.length}, odd: ${affineGrid.length}→${oddFits.length} candidates).`,
    };
    return [
      {
        ...makeAxiomState(
          schema,
          effTrials,
          false,
          confirmTarget,
          `четн.(${bestE.k}y+${bestE.m}): ${bestE.hits}, нечетн.(${bestO.k}x+${bestO.m}): ${bestO.hits}`
        ),
        synthMeta: {
          kind: 'piecewise_mod2',
          ek: bestE.k,
          em: bestE.m,
          ok: bestO.k,
          om: bestO.m,
        },
      },
    ];
  }

  // All global and piecewise candidates refuted!
  const deadSchema: AxiomSchema = {
    id: 'synth_piecewise_mod2',
    kind: 'unary_and_binary',
    formula: '∀x  (f(x) ∈ Lin_{⊕, c₁}(x mod 2))',
    latex: '\\forall x\\;\\bigl(f(x) \\in \\mathrm{Lin}_{\\oplus, c_1}(x \\bmod 2)\\bigr)',
    descRu: `Все ${affineGrid.length} глобальных и ${evenGrid.length}×${affineGrid.length} кусочно-линейных термов опровергнуты наблюдениями.`,
    descEn: `All ${affineGrid.length} global and ${evenGrid.length}×${affineGrid.length} piecewise-linear terms refuted.`,
  };
  return [makeAxiomState(deadSchema, 0, true, confirmTarget, '0 выживших термов')];
}
