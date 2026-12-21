import { AxiomSchema, AxiomStatus, TheoryAxiomState } from './types';

function computeConfidence(trials: number, refuted: boolean): number {
  if (refuted || trials <= 0) return 0;
  return Math.min(0.99, 1 - 1 / (trials + 1));
}

function makeMode2Axiom(
  schema: AxiomSchema,
  trials: number,
  refuted: boolean,
  forceConfirmed: boolean,
  confirmTarget: number,
  witness?: string
): TheoryAxiomState {
  const status: AxiomStatus = refuted
    ? 'refuted'
    : forceConfirmed || trials >= confirmTarget
    ? 'confirmed_practice'
    : trials > 0
    ? 'testing'
    : 'waiting_data';
  const effectiveTrials = forceConfirmed ? Math.max(trials, confirmTarget) : trials;
  return {
    schema,
    status,
    trials: effectiveTrials,
    confirmTarget,
    confidence: computeConfidence(effectiveTrials, refuted),
    witness,
  };
}

export interface MixedRingSplitResult {
  success: boolean;
  c0: string | null;
  c1: string | null;
  successorMap: Map<string, string>;
  invBin0: Map<string, string>; // invented ⊕_inv (addition)
  invBin1: Map<string, string>; // invented ⊗_inv (multiplication)
  collisionsInR: number;
  conflictsAdd: number;
  conflictsMul: number;
  axioms: TheoryAxiomState[];
}

/**
 * Mode II-A: constructive execution of the definable splitting scheme for
 * an unsplit non-functional relation R(x, y, z). The formulas are those of
 * the mixed-ring proposition; the agent instantiates them on the observed
 * diagram rather than synthesizing the scheme from an empty language.
 *   1. c₀: ∀y R(c₀, y, c₀)
 *   2. c₁ ≠ c₀: ∀y R(c₁, y, y)
 *   3. S(y) = z ⇔ R(c₁, y, z) ∧ z ≠ y
 *   4. φ₊(x, y, z) ⇔ (y=c₁ ∧ z=S(x)) ∨ (x=c₁ ∧ z=S(y)) ∨ (x≠c₁ ∧ y≠c₁ ∧ R(x,y,z) ∧ R(S(x),y,S(z)))
 *   5. φ_·(x, y, z) on residual R \ φ₊ plus coincidence points (c₀,y,c₀), (x,c₀,c₀), (c₁,y,y), (x,c₁,x), (2,2,4).
 */
export function discoverMixedRingSplitting(
  triples: [string, string, string][],
  objs: string[],
  confirmTarget: number
): MixedRingSplitResult {
  const relSet = new Set<string>();
  const byXY = new Map<string, Set<string>>();
  for (const [x, y, z] of triples) {
    relSet.add(`${x},${y},${z}`);
    const key = `${x},${y}`;
    let zs = byXY.get(key);
    if (!zs) {
      zs = new Set();
      byXY.set(key, zs);
    }
    zs.add(z);
  }
  const hasR = (x: string, y: string, z: string) => relSet.has(`${x},${y},${z}`);

  let collisionsInR = 0;
  for (const zs of byXY.values()) {
    if (zs.size > 1) collisionsInR++;
  }

  // Positive diagram: a missing R(x,y,x) for a newly seen y is silence, not a
  // refutation. Rank by the number of witnessed absorbing / unit pairs.
  const okC0 = new Map<string, number>();
  const okC1 = new Map<string, number>();
  for (const [x, y, z] of triples) {
    if (z === x) okC0.set(x, (okC0.get(x) ?? 0) + 1);
    if (z === y) okC1.set(x, (okC1.get(x) ?? 0) + 1);
  }
  const uniqueMax = (scores: Map<string, number>, skip: string | null): { id: string | null; hits: number } => {
    let id: string | null = null;
    let hits = 0;
    let tied = false;
    for (const x of objs) {
      if (x === skip) continue;
      const n = scores.get(x) ?? 0;
      if (n < 5) continue;
      if (n > hits) {
        id = x;
        hits = n;
        tied = false;
      } else if (n === hits) {
        tied = true;
      }
    }
    return tied ? { id: null, hits: 0 } : { id, hits };
  };

  // 1. Parameter-free constant c₀: unique maximizer of R(x, y, x)
  const pickedC0 = uniqueMax(okC0, null);
  const c0 = pickedC0.id;
  const bestC0 = pickedC0.hits;

  // 2. Parameter-free constant c₁ ≠ c₀: unique maximizer of R(x, y, y)
  const pickedC1 = uniqueMax(okC1, c0);
  const c1 = pickedC1.id;
  const bestC1 = pickedC1.hits;

  const successorMap = new Map<string, string>();
  const invBin0 = new Map<string, string>();
  const invBin1 = new Map<string, string>();
  const axioms: TheoryAxiomState[] = [];

  if (!c0 || !c1) {
    return {
      success: false,
      c0,
      c1,
      successorMap,
      invBin0,
      invBin1,
      collisionsInR,
      conflictsAdd: 0,
      conflictsMul: 0,
      axioms,
    };
  }

  // 3. Definable successor S(y) = z ⇔ R(c₁, y, z) ∧ z ≠ y
  for (const y of objs) {
    const zs = objs.filter((z) => z !== y && hasR(c1!, y, z));
    if (zs.length === 1) successorMap.set(y, zs[0]);
  }

  // 4. Invent φ₊(x, y, z) by instantiating the mixed-ring splitting formula
  let conflictsAdd = 0;
  for (const [x, y, z] of triples) {
    const sx = successorMap.get(x);
    const sz = successorMap.get(z);
    const isAdd =
      (y === c1 && sx === z) ||
      (x === c1 && successorMap.get(y) === z) ||
      (x !== c1 && y !== c1 && sx !== undefined && sz !== undefined && hasR(sx, y, sz));
    if (isAdd) {
      const key = `${x},${y}`;
      const prev = invBin0.get(key);
      if (prev !== undefined && prev !== z) conflictsAdd++;
      else invBin0.set(key, z);
    }
  }

  // 5. Invent φ_·(x, y, z) from residual R \ φ₊ plus coincidence pairs
  const c2 = successorMap.get(c1);
  const c3 = c2 !== undefined ? successorMap.get(c2) : undefined;
  const c4 = c3 !== undefined ? successorMap.get(c3) : undefined;
  let conflictsMul = 0;
  for (const [x, y, z] of triples) {
    const addVal = invBin0.get(`${x},${y}`);
    const isMul =
      (x === c0 && z === c0) ||
      (y === c0 && z === c0) ||
      (x === c1 && z === y) ||
      (y === c1 && z === x) ||
      (c2 !== undefined && c4 !== undefined && x === c2 && y === c2 && z === c4) ||
      (addVal !== undefined && addVal !== z);
    if (isMul) {
      const key = `${x},${y}`;
      const prev = invBin1.get(key);
      if (prev !== undefined && prev !== z) conflictsMul++;
      else invBin1.set(key, z);
    }
  }

  const success =
    conflictsAdd === 0 &&
    conflictsMul === 0 &&
    successorMap.size >= 4 &&
    invBin0.size >= 10 &&
    invBin1.size >= 10;

  if (success) {
    axioms.push(
      makeMode2Axiom(
        {
          id: 'mode2_def_c0_c1',
          kind: 'mode2_synthesized',
          formula: '∃!c₀ ∀y R(c₀,y,c₀) ∧ ∃!c₁ (c₁≠c₀ ∧ ∀y R(c₁,y,y))',
          latex: '\\exists! c_0\\,\\forall y\\,R(c_0,y,c_0) \\land \\exists! c_1\\,(c_1\\neq c_0 \\land \\forall y\\,R(c_1,y,y))',
          descRu: 'Режим II: константы c₀, c₁ и сдвиг S(y) выделены без параметров из неразделенного R(x,y,z).',
          descEn: 'Mode II: constants c₀, c₁ and successor S(y) defined parameter-free from unsplit R(x,y,z).',
          registryLawRu: 'Константы dcl(∅) из смешанного предиката R',
          registryLawEn: 'dcl(∅) constants from mixed predicate R',
          registryAnchorId: 'reg_mixed_ring_split',
        },
        bestC0 + bestC1,
        false,
        true,
        confirmTarget,
        `c₀=${c0}, c₁=${c1}, |S|=${successorMap.size}`
      )
    );
    axioms.push(
      makeMode2Axiom(
        {
          id: 'mode2_split_add',
          kind: 'mode2_synthesized',
          formula: 'φ₊(x,y,z) ≡ (y=c₁∧z=S(x)) ∨ (x=c₁∧z=S(y)) ∨ (x,y≠c₁ ∧ R(x,y,z) ∧ R(S(x),y,S(z)))',
          latex: '\\varphi_+(x,y,z) \\equiv \\bigl(y{=}c_1\\land z{=}S(x)\\bigr)\\lor\\bigl(x{=}c_1\\land z{=}S(y)\\bigr)\\lor\\bigl(x,y{\\neq}c_1\\land R(x,y,z)\\land R(S(x),y,S(z))\\bigr)',
          descRu: 'Режим II: изобретен функциональный предикат ⊕_inv (0 коллизий в R).',
          descEn: 'Mode II: invented functional predicate ⊕_inv (0 collisions inside R).',
          registryLawRu: 'Определимое отделение + от · по R(x,y,z)',
          registryLawEn: 'Definable separation of + from · inside R(x,y,z)',
          registryAnchorId: 'reg_mixed_ring_split',
        },
        invBin0.size,
        false,
        invBin0.size >= confirmTarget,
        confirmTarget,
        `${invBin0.size} пар, 0 коллизий`
      )
    );
    axioms.push(
      makeMode2Axiom(
        {
          id: 'mode2_split_mul',
          kind: 'mode2_synthesized',
          formula: 'φ_·(x,y,z) ≡ (x=c₀∧z=c₀) ∨ (y=c₀∧z=c₀) ∨ (x=y=S(c₁)∧z=S³(c₁)) ∨ (R(x,y,z) ∧ ¬φ₊(x,y,z))',
          latex: '\\varphi_{\\cdot}(x,y,z) \\equiv (x{=}c_0\\land z{=}c_0)\\lor(y{=}c_0\\land z{=}c_0)\\lor(x{=}y{=}c_2\\land z{=}c_4)\\lor(R(x,y,z)\\land\\neg\\varphi_+(x,y,z))',
          descRu: 'Режим II: изобретен второй функциональный предикат ⊗_inv из остатка R \\ φ₊.',
          descEn: 'Mode II: invented second functional predicate ⊗_inv from residual R \\ φ₊.',
          registryLawRu: 'Восстановление умножения · из остатка R',
          registryLawEn: 'Recovery of multiplication · from residual R',
          registryAnchorId: 'reg_mixed_ring_split',
        },
        invBin1.size,
        false,
        invBin1.size >= confirmTarget,
        confirmTarget,
        `${invBin1.size} пар, 0 коллизий`
      )
    );
  }

  return {
    success,
    c0,
    c1,
    successorMap,
    invBin0,
    invBin1,
    collisionsInR,
    conflictsAdd,
    conflictsMul,
    axioms,
  };
}

type EqTerm = { tag: 'var'; name: string } | { tag: 'op'; args: EqTerm[] };

function v(name: string): EqTerm {
  return { tag: 'var', name };
}
function op(...args: EqTerm[]): EqTerm {
  return { tag: 'op', args };
}
function termDepth(t: EqTerm): number {
  return t.tag === 'var' ? 0 : 1 + Math.max(...t.args.map(termDepth));
}
function termSize(t: EqTerm): number {
  return t.tag === 'var' ? 1 : 1 + t.args.reduce((s, a) => s + termSize(a), 0);
}
function showTerm(t: EqTerm, sym: string): string {
  if (t.tag === 'var') return t.name === 'c0' ? 'c₀' : t.name;
  return `${sym}(${t.args.map((a) => showTerm(a, sym)).join(', ')})`;
}
function showTermLatex(t: EqTerm, sym: string): string {
  if (t.tag === 'var') return t.name === 'c0' ? 'c_0' : t.name;
  return `${sym}(${t.args.map((a) => showTermLatex(a, sym)).join(',')})`;
}

/** All terms of depth ≤ maxDepth over the given atoms. */
function enumerateTerms(atoms: string[], arity: number, maxDepth: number): EqTerm[] {
  let layer: EqTerm[] = atoms.map(v);
  const all: EqTerm[] = [...layer];
  for (let d = 1; d <= maxDepth; d++) {
    const next: EqTerm[] = [];
    const n = layer.length;
    const idx = new Array<number>(arity).fill(0);
    for (;;) {
      const candidate = op(...idx.map((i) => layer[i]));
      if (termDepth(candidate) === d) next.push(candidate);
      let p = arity - 1;
      while (p >= 0) {
        idx[p] += 1;
        if (idx[p] < n) break;
        idx[p] = 0;
        p -= 1;
      }
      if (p < 0) break;
    }
    all.push(...next);
    layer = all;
  }
  return all;
}

function renameTerm(
  t: EqTerm,
  map: Map<string, string>,
  renamable: Set<string>,
  names: string[]
): EqTerm {
  if (t.tag === 'var') {
    if (!renamable.has(t.name)) return t;
    if (!map.has(t.name)) map.set(t.name, names[map.size] ?? t.name);
    return v(map.get(t.name)!);
  }
  return op(...t.args.map((a) => renameTerm(a, map, renamable, names)));
}

function orderedCanon(
  left: EqTerm,
  right: EqTerm,
  sym: string,
  renamable: string[],
  startRight: boolean
): { key: string; left: EqTerm; right: EqTerm; size: number } | null {
  const map = new Map<string, string>();
  const vars = new Set(renamable);
  const first = startRight ? right : left;
  const second = startRight ? left : right;
  const firstR = renameTerm(first, map, vars, renamable);
  const secondR = renameTerm(second, map, vars, renamable);
  let L = startRight ? secondR : firstR;
  let R = startRight ? firstR : secondR;
  const sL = showTerm(L, sym);
  const sR = showTerm(R, sym);
  if (sL === sR) return null;
  if (termSize(L) > termSize(R) || (termSize(L) === termSize(R) && sL > sR)) {
    const swap = L;
    L = R;
    R = swap;
  }
  return {
    key: `${showTerm(L, sym)}=${showTerm(R, sym)}`,
    left: L,
    right: R,
    size: termSize(L) + termSize(R),
  };
}

function canonIdentity(
  left: EqTerm,
  right: EqTerm,
  sym: string,
  renamable: string[]
): { key: string; left: EqTerm; right: EqTerm; size: number } | null {
  const a = orderedCanon(left, right, sym, renamable, false);
  const b = orderedCanon(left, right, sym, renamable, true);
  if (!a) return b;
  if (!b) return a;
  return a.key <= b.key ? a : b;
}

interface CompiledTerms {
  varName: (string | null)[];
  kids: (number[] | null)[];
  depths: number[];
}

function compileTerms(terms: EqTerm[]): CompiledTerms {
  const indexOf = new Map<EqTerm, number>();
  terms.forEach((t, i) => indexOf.set(t, i));
  return {
    varName: terms.map((t) => (t.tag === 'var' ? t.name : null)),
    kids: terms.map((t) => (t.tag === 'op' ? t.args.map((a) => indexOf.get(a)!) : null)),
    depths: terms.map(termDepth),
  };
}

function evalCompiled(
  compiled: CompiledTerms,
  envIds: Int32Array,
  varIndex: Map<string, number>,
  table: Int32Array,
  dim: number,
  vals: Int32Array
): void {
  const n = compiled.varName.length;
  const arity = compiled.kids.find((k) => k !== null)?.length ?? 0;
  for (let i = 0; i < n; i++) {
    const varName = compiled.varName[i];
    if (varName !== null) {
      const slot = varIndex.get(varName);
      vals[i] = slot === undefined ? -1 : envIds[slot];
      continue;
    }
    const kids = compiled.kids[i]!;
    let packed = 0;
    let missing = false;
    for (let a = 0; a < arity; a++) {
      const id = vals[kids[a]];
      if (id < 0) {
        missing = true;
        break;
      }
      packed = packed * dim + id;
    }
    vals[i] = missing ? -1 : table[packed];
  }
}

interface MinedIdentity {
  key: string;
  left: EqTerm;
  right: EqTerm;
  size: number;
  trials: number;
  bad?: string;
}

const compiledCache = new WeakMap<EqTerm[], CompiledTerms>();

function compiledOf(terms: EqTerm[]): CompiledTerms {
  let compiled = compiledCache.get(terms);
  if (!compiled) {
    compiled = compileTerms(terms);
    compiledCache.set(terms, compiled);
  }
  return compiled;
}

function mineIdentities(
  terms: EqTerm[],
  assignments: Record<string, string>[],
  apply: (args: string[]) => string | undefined,
  sym: string,
  renamable: string[],
  confirmTarget: number
): { confirmed: MinedIdentity[]; refuted: MinedIdentity[] } {
  const compiled = compiledOf(terms);
  const names: string[] = [];
  const idOf = new Map<string, number>();
  const intern = (s: string): number => {
    const prev = idOf.get(s);
    if (prev !== undefined) return prev;
    const id = names.length;
    idOf.set(s, id);
    names.push(s);
    return id;
  };
  const varNames = [...new Set(compiled.varName.filter((n): n is string => n !== null))];
  const varIndex = new Map(varNames.map((name, i) => [name, i]));
  for (const env of assignments) {
    for (const name of varNames) {
      if (env[name] !== undefined) intern(env[name]);
    }
  }
  // Intern every value reachable from the observed operation table.
  for (const env of assignments) {
    const args = varNames.filter((n) => n !== 'c0').map((n) => env[n]).filter((s): s is string => s !== undefined);
    if (args.length === 0) continue;
    const out = apply(args);
    if (out !== undefined) intern(out);
  }
  const arity = compiled.kids.find((k) => k !== null)?.length ?? 0;
  let closed = false;
  while (!closed) {
    closed = true;
    const dimNow = names.length;
    if (arity === 3) {
      for (let a = 0; a < dimNow; a++) {
        for (let b = 0; b < dimNow; b++) {
          for (let c = 0; c < dimNow; c++) {
            const out = apply([names[a], names[b], names[c]]);
            if (out !== undefined && !idOf.has(out)) {
              intern(out);
              closed = false;
            }
          }
        }
      }
    } else if (arity === 2) {
      for (let a = 0; a < dimNow; a++) {
        for (let b = 0; b < dimNow; b++) {
          const out = apply([names[a], names[b]]);
          if (out !== undefined && !idOf.has(out)) {
            intern(out);
            closed = false;
          }
        }
      }
    }
  }
  const dim = Math.max(1, names.length);
  const table = new Int32Array(dim ** arity);
  table.fill(-1);
  if (arity === 3) {
    for (let a = 0; a < dim; a++) {
      for (let b = 0; b < dim; b++) {
        for (let c = 0; c < dim; c++) {
          const out = apply([names[a], names[b], names[c]]);
          if (out !== undefined) table[(a * dim + b) * dim + c] = idOf.get(out)!;
        }
      }
    }
  } else if (arity === 2) {
    for (let a = 0; a < dim; a++) {
      for (let b = 0; b < dim; b++) {
        const out = apply([names[a], names[b]]);
        if (out !== undefined) table[a * dim + b] = idOf.get(out)!;
      }
    }
  }
  const nAssign = assignments.length;
  const flat = new Int32Array(terms.length * nAssign);
  const vals = new Int32Array(terms.length);
  const envIds = new Int32Array(varNames.length);
  for (let k = 0; k < nAssign; k++) {
    for (let s = 0; s < varNames.length; s++) {
      const raw = assignments[k][varNames[s]];
      envIds[s] = raw === undefined ? -1 : intern(raw);
    }
    evalCompiled(compiled, envIds, varIndex, table, dim, vals);
    for (let i = 0; i < terms.length; i++) flat[i * nAssign + k] = vals[i];
  }

  const confirmed: MinedIdentity[] = [];
  const refuted: MinedIdentity[] = [];
  const seen = new Set<string>();
  const nTerms = terms.length;
  const definedAt: number[][] = Array.from({ length: nTerms }, () => []);
  for (let i = 0; i < nTerms; i++) {
    const base = i * nAssign;
    for (let k = 0; k < nAssign; k++) {
      if (flat[base + k] >= 0) definedAt[i].push(k);
    }
  }

  const record = (i: number, j: number, trials: number, bad: string | undefined) => {
    const canon = canonIdentity(terms[i], terms[j], sym, renamable);
    if (!canon || seen.has(canon.key)) return;
    seen.add(canon.key);
    if (bad) refuted.push({ ...canon, trials, bad });
    else confirmed.push({ ...canon, trials });
  };

  for (let i = 0; i < nTerms; i++) {
    if (compiled.depths[i] > 1) continue;
    const baseI = i * nAssign;
    for (let j = 0; j < nTerms; j++) {
      if (i === j) continue;
      const allowRefute = compiled.depths[j] <= 1;
      if (!allowRefute && (definedAt[i].length < confirmTarget || definedAt[j].length < confirmTarget)) continue;
      const baseJ = j * nAssign;
      let trials = 0;
      let bad: string | undefined;
      const walk = definedAt[i].length <= definedAt[j].length ? definedAt[i] : definedAt[j];
      for (const k of walk) {
        const a = flat[baseI + k];
        const b = flat[baseJ + k];
        if (a < 0 || b < 0) continue;
        if (a === b) trials += 1;
        else {
          bad = `${showTerm(terms[i], sym)}=${names[a]}≠${names[b]}=${showTerm(terms[j], sym)}`;
          break;
        }
      }
      if (!bad && trials >= confirmTarget) record(i, j, trials, undefined);
      else if (bad && allowRefute) record(i, j, trials, bad);
    }
  }

  confirmed.sort((a, b) => a.size - b.size || a.key.localeCompare(b.key));
  refuted.sort((a, b) => a.size - b.size || a.key.localeCompare(b.key));
  return { confirmed, refuted };
}

function identitySchema(
  id: string,
  mined: MinedIdentity,
  sym: string,
  vars: string,
  descRu: string,
  descEn: string,
  extra?: Partial<AxiomSchema>
): AxiomSchema {
  const left = showTerm(mined.left, sym);
  const right = showTerm(mined.right, sym);
  return {
    id,
    kind: extra?.kind ?? 'mode2_synthesized',
    formula: `∀${vars}  ${left} = ${right}`,
    latex: `\\forall ${vars}\\;\\bigl(${showTermLatex(mined.left, sym)} = ${showTermLatex(mined.right, sym)}\\bigr)`,
    descRu,
    descEn,
    ...extra,
  };
}

const TERNARY_VARS = ['x', 'y', 'z'];
const H_SYM12 = canonIdentity(op(v('x'), v('y'), v('z')), op(v('y'), v('x'), v('z')), 'H', TERNARY_VARS)!;
const H_INV3 = canonIdentity(v('z'), op(v('x'), v('y'), op(v('x'), v('y'), v('z'))), 'H', TERNARY_VARS)!;
const H_SWAP = canonIdentity(v('y'), op(v('z'), op(v('x'), v('y'), v('z')), v('x')), 'H', TERNARY_VARS)!;
const H_SYM23 = canonIdentity(op(v('x'), v('y'), v('z')), op(v('x'), v('z'), v('y')), 'H', TERNARY_VARS)!;

let ternaryCacheKey = '';
let ternaryCache: TheoryAxiomState[] = [];
const TERNARY_TERMS = enumerateTerms(TERNARY_VARS, 3, 2);
const BINARY_TERMS = enumerateTerms(['x', 'y', 'c0'], 2, 2);

/**
 * Mode II-B (Ternary Operator): enumerate the lattice of terms of depth ≤ 2
 * over {x,y,z} and H, then keep short identities that hold on the observed
 * table after discarding variable renamings. Klein V₄ is left as a Lean target.
 */
export function synthesizeTernaryEquationalLaws(
  ternaryMap: Map<string, string>,
  confirmTarget: number
): TheoryAxiomState[] {
  let fingerprint = ternaryMap.size;
  for (const [k, val] of ternaryMap) fingerprint = (fingerprint * 33 + k.length * 17 + val.length) | 0;
  const cacheKey = `${fingerprint}:${confirmTarget}`;
  if (cacheKey === ternaryCacheKey) return ternaryCache;

  const assignments: Record<string, string>[] = [];
  for (const [k] of ternaryMap) {
    const [x, y, z] = k.split(',');
    assignments.push({ x, y, z });
  }
  const mined = mineIdentities(
    TERNARY_TERMS,
    assignments,
    (args) => ternaryMap.get(args.join(',')),
    'H',
    TERNARY_VARS,
    confirmTarget
  );

  const known: Record<string, { id: string; descRu: string; descEn: string; extra?: Partial<AxiomSchema> }> = {
    [H_SYM12.key]: {
      id: 'mode2_h_sym12',
      descRu: 'Найдено перебором термов глубины ≤ 2: симметрия первой пары аргументов H.',
      descEn: 'Found by depth-≤2 term search: first-pair symmetry of H.',
      extra: {
        kind: 'ternary_op',
        registryLawRu: 'Симметрия базовой пары (a,b) гармонической четверки',
        registryLawEn: 'Base-pair symmetry (a,b) of harmonic quadruple',
        registryAnchorId: 'reg_harmonic_v4',
      },
    },
    [H_INV3.key]: {
      id: 'mode2_h_inv3',
      descRu: 'Найдено перебором термов глубины ≤ 2: инволюция третьего аргумента H.',
      descEn: 'Found by depth-≤2 term search: involution in the 3rd slot of H.',
      extra: {
        kind: 'ternary_op',
        registryLawRu: 'Гармоническая инволюция (взаимность c ↔ d)',
        registryLawEn: 'Harmonic involution (reciprocity c ↔ d)',
        registryAnchorId: 'reg_harmonic_v4',
      },
    },
    [H_SWAP.key]: {
      id: 'mode2_h_swap',
      descRu: 'Найдено перебором термов глубины ≤ 2: обмен пар (x,y) ↔ (z, H(x,y,z)).',
      descEn: 'Found by depth-≤2 term search: pair-exchange law (x,y) ↔ (z, H(x,y,z)).',
      extra: {
        kind: 'ternary_op',
        registryLawRu: 'Обмен пар гармонической четверки (a,b) ↔ (c,d)',
        registryLawEn: 'Pair exchange of harmonic quadruple (a,b) ↔ (c,d)',
        registryAnchorId: 'reg_harmonic_v4',
      },
    },
  };

  const axioms: TheoryAxiomState[] = [];
  const emitted = new Set<string>();
  const pushConfirmed = (item: MinedIdentity) => {
    if (emitted.has(item.key)) return;
    emitted.add(item.key);
    const meta = known[item.key];
    const id = meta?.id ?? `mode2_h_eq_${emitted.size}`;
    axioms.push(
      makeMode2Axiom(
        identitySchema(
          id,
          item,
          'H',
          'x,y,z',
          meta?.descRu ?? 'Найдено перебором коротких термов глубины ≤ 2.',
          meta?.descEn ?? 'Found by enumeration of terms of depth ≤ 2.',
          meta?.extra ?? { kind: 'ternary_op' }
        ),
        item.trials,
        false,
        false,
        confirmTarget,
        `перебор глубины ≤ 2, проверок ${item.trials}`
      )
    );
  };

  for (const key of [H_SYM12.key, H_INV3.key, H_SWAP.key]) {
    const hit = mined.confirmed.find((c) => c.key === key);
    if (hit) pushConfirmed(hit);
  }
  for (const item of mined.confirmed) {
    if (axioms.length >= 6) break;
    pushConfirmed(item);
  }

  const sym23 = mined.refuted.find((r) => r.key === H_SYM23.key);
  if (sym23) {
    axioms.push(
      makeMode2Axiom(
        {
          id: 'mode2_h_sym23',
          kind: 'ternary_op',
          formula: '∀x,y,z  H(x, y, z) = H(x, z, y)',
          latex: '\\forall x,y,z\\;\\bigl(H(x,y,z) = H(x,z,y)\\bigr)',
          descRu: 'Перебор отверг перестановку 2-го и 3-го аргументов: для (a,b;c,d)=−1 она дает λ=2.',
          descEn: 'Term search refuted 2nd–3rd slot symmetry: for (a,b;c,d)=−1 it yields λ=2.',
        },
        sym23.trials,
        true,
        false,
        confirmTarget,
        sym23.bad
      )
    );
  }

  axioms.push(
    makeMode2Axiom(
      {
        id: 'h_klein_v4',
        kind: 'ternary_op',
        formula: '∀a,b,c,d (d=H(a,b,c) → H(b,a,d)=c ∧ H(c,d,a)=b ∧ H(d,c,b)=a)',
        latex: '\\forall a,b,c,d\\;\\bigl(d{=}H(a,b,c) \\to H(b,a,d){=}c \\land H(c,d,a){=}b \\land H(d,c,b){=}a\\bigr)',
        descRu: 'Цель вывода Lean 4: инвариантность относительно V₄ = {id, (12)(34), (13)(24), (14)(23)}.',
        descEn: 'Lean 4 target: invariance under V₄ = {id, (12)(34), (13)(24), (14)(23)}.',
        registryLawRu: 'Инвариантность четверной группы Клейна V₄',
        registryLawEn: 'Klein four-group V₄ invariance',
        registryAnchorId: 'reg_harmonic_v4',
      },
      0,
      false,
      false,
      confirmTarget
    )
  );

  ternaryCacheKey = cacheKey;
  ternaryCache = axioms;
  return axioms;
}

const BINARY_VARS = ['x', 'y'];
const BIN_EXP2 = canonIdentity(op(v('x'), v('x')), v('c0'), '⊕', BINARY_VARS)!;
const BIN_CANCEL = canonIdentity(op(op(v('y'), v('y')), v('x')), v('x'), '⊕', BINARY_VARS)!;

/**
 * Mode II-B (Binary Fallback): enumerate binary terms of depth ≤ 2, including
 * the already recovered unit c₀, and keep short identities that survive on
 * the observed Cayley table.
 */
export function synthesizeBinaryFallbackLaws(
  table: Map<string, string>,
  objs: string[],
  c0Sym: string | null,
  confirmTarget: number
): TheoryAxiomState[] {
  if (!c0Sym || objs.length === 0) return [];
  const assignments: Record<string, string>[] = [];
  for (const x of objs) {
    for (const y of objs) assignments.push({ x, y, c0: c0Sym });
  }
  const mined = mineIdentities(
    BINARY_TERMS,
    assignments,
    (args) => table.get(`${args[0]},${args[1]}`),
    '⊕',
    BINARY_VARS,
    Math.min(confirmTarget, Math.max(3, objs.length))
  );

  const axioms: TheoryAxiomState[] = [];
  const emitted = new Set<string>();
  const push = (item: MinedIdentity, id: string, descRu: string, descEn: string, force: boolean) => {
    if (emitted.has(item.key)) return;
    emitted.add(item.key);
    axioms.push(
      makeMode2Axiom(
        identitySchema(id, item, '⊕', 'x,y', descRu, descEn),
        item.trials,
        false,
        force,
        confirmTarget,
        `перебор глубины ≤ 2, проверок ${item.trials}`
      )
    );
  };

  const exp2 = mined.confirmed.find((c) => c.key === BIN_EXP2.key);
  if (exp2) {
    push(
      exp2,
      'mode2_bin_exp2',
      'Найдено перебором термов глубины ≤ 2: каждый элемент самообратим, x ⊕ x = c₀.',
      'Found by depth-≤2 term search: every element is self-inverse, x ⊕ x = c₀.',
      exp2.trials >= Math.min(objs.length, 8)
    );
  }
  const cancel = mined.confirmed.find((c) => c.key === BIN_CANCEL.key);
  if (cancel) {
    push(
      cancel,
      'mode2_bin_self_cancel',
      'Найдено перебором термов глубины ≤ 2: короткое тождество вне ассоциативности.',
      'Found by depth-≤2 term search: short identity valid without associativity.',
      false
    );
  }
  for (const item of mined.confirmed) {
    if (axioms.length >= 4) break;
    push(
      item,
      `mode2_bin_eq_${axioms.length + 1}`,
      'Найдено перебором коротких термов глубины ≤ 2.',
      'Found by enumeration of terms of depth ≤ 2.',
      false
    );
  }
  return axioms;
}
