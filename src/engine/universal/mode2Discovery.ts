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
 * Mode II-A: Blind Predicate Invention on an Unsplit Non-Functional Relation R(x, y, z).
 * Executes the parameter-free first-order splitting formulas of Proposition 3.4:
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

  // 1. Parameter-free constant c₀: unique x with maximal R(x, y, x) hits and zero missing observed pairs
  const okC0 = new Map<string, number>();
  const seenYByX = new Map<string, Set<string>>();
  for (const [x, y, z] of triples) {
    let ys = seenYByX.get(x);
    if (!ys) {
      ys = new Set();
      seenYByX.set(x, ys);
    }
    ys.add(y);
    if (z === x) okC0.set(x, (okC0.get(x) ?? 0) + 1);
  }
  let c0: string | null = null;
  let bestC0 = 0;
  for (const x of objs) {
    const hits = okC0.get(x) ?? 0;
    const ys = seenYByX.get(x);
    if (hits >= 5 && ys && Array.from(ys).every((y) => hasR(x, y, x))) {
      if (hits > bestC0) {
        bestC0 = hits;
        c0 = x;
      }
    }
  }

  // 2. Parameter-free constant c₁ ≠ c₀: unique x maximizing R(x, y, y) hits
  const okC1 = new Map<string, number>();
  for (const [x, y, z] of triples) {
    if (z === y) okC1.set(x, (okC1.get(x) ?? 0) + 1);
  }
  let c1: string | null = null;
  let bestC1 = 0;
  for (const x of objs) {
    if (x === c0) continue;
    const hits = okC1.get(x) ?? 0;
    const ys = seenYByX.get(x);
    if (hits >= 5 && ys && Array.from(ys).every((y) => hasR(x, y, y))) {
      if (hits > bestC1) {
        bestC1 = hits;
        c1 = x;
      }
    }
  }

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

  // 4. Invent φ₊(x, y, z) using Proposition 3.4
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

/**
 * Mode II-B (Ternary Operator): Bounded-depth equational law miner over H(x, y, z).
 * Tests candidate universal identities of depth <= 2 without hardcoded geometry formulas,
 * discovering the generating basis of the harmonic fourth-point operator on CP^1
 * while refuting full 3-symmetry H(x,y,z) = H(x,z,y).
 */
export function synthesizeTernaryEquationalLaws(
  ternaryMap: Map<string, string>,
  confirmTarget: number
): TheoryAxiomState[] {
  const triples: [string, string, string, string][] = [];
  for (const [k, d] of ternaryMap) {
    const [a, b, c] = k.split(',');
    triples.push([a, b, c, d]);
  }
  const getH = (a: string, b: string, c: string): string | undefined =>
    ternaryMap.get(`${a},${b},${c}`);

  const axioms: TheoryAxiomState[] = [];

  // 1. Base-pair symmetry: ∀x,y,z H(x,y,z) = H(y,x,z)
  let sym12Trials = 0;
  let sym12Bad: string | undefined;
  for (const [a, b, c, d] of triples) {
    const sw = getH(b, a, c);
    if (sw !== undefined) {
      if (sw === d) sym12Trials++;
      else sym12Bad = `H(${a},${b},${c})=${d}≠${sw}=H(${b},${a},${c})`;
    }
  }
  axioms.push(
    makeMode2Axiom(
      {
        id: 'mode2_h_sym12',
        kind: 'ternary_op',
        formula: '∀x,y,z  H(x, y, z) = H(y, x, z)',
        latex: '\\forall x,y,z\\;\\bigl(H(x,y,z) = H(y,x,z)\\bigr)',
        descRu: 'Синтезировано (Режим II): симметрия первой пары аргументов тернарного оператора H.',
        descEn: 'Synthesized (Mode II): first-pair symmetry of ternary operator H.',
        registryLawRu: 'Симметрия базовой пары (a,b) гармонической четверки',
        registryLawEn: 'Base-pair symmetry (a,b) of harmonic quadruple',
        registryAnchorId: 'reg_harmonic_v4',
      },
      sym12Trials,
      Boolean(sym12Bad),
      false,
      confirmTarget,
      sym12Bad
    )
  );

  // 2. Third-slot involution / harmonic reciprocity: ∀x,y,z H(x,y,H(x,y,z)) = z
  let inv3Trials = 0;
  let inv3Bad: string | undefined;
  for (const [a, b, c, d] of triples) {
    const back = getH(a, b, d);
    if (back !== undefined) {
      if (back === c) inv3Trials++;
      else inv3Bad = `H(${a},${b},H(${a},${b},${c}))=${back}≠${c}`;
    }
  }
  axioms.push(
    makeMode2Axiom(
      {
        id: 'mode2_h_inv3',
        kind: 'ternary_op',
        formula: '∀x,y,z  H(x, y, H(x, y, z)) = z',
        latex: '\\forall x,y,z\\;\\bigl(H(x,y,H(x,y,z)) = z\\bigr)',
        descRu: 'Синтезировано (Режим II): инволютивная обратимость 3-го аргумента H.',
        descEn: 'Synthesized (Mode II): involutive reciprocity in 3rd slot of H.',
        registryLawRu: 'Гармоническая инволюция (взаимность c ↔ d)',
        registryLawEn: 'Harmonic involution (reciprocity c ↔ d)',
        registryAnchorId: 'reg_harmonic_v4',
      },
      inv3Trials,
      Boolean(inv3Bad),
      false,
      confirmTarget,
      inv3Bad
    )
  );

  // 3. Pair-exchange law: ∀x,y,z H(z, H(x,y,z), x) = y
  let swapTrials = 0;
  let swapBad: string | undefined;
  for (const [a, b, c, d] of triples) {
    const back = getH(c, d, a);
    if (back !== undefined) {
      if (back === b) swapTrials++;
      else swapBad = `H(${c},H(${a},${b},${c}),${a})=${back}≠${b}`;
    }
  }
  axioms.push(
    makeMode2Axiom(
      {
        id: 'mode2_h_swap',
        kind: 'ternary_op',
        formula: '∀x,y,z  H(z, H(x, y, z), x) = y',
        latex: '\\forall x,y,z\\;\\bigl(H(z, H(x,y,z), x) = y\\bigr)',
        descRu: 'Синтезировано (Режим II): обмен пар (x,y) ↔ (z, H(x,y,z)).',
        descEn: 'Synthesized (Mode II): pair-exchange law (x,y) ↔ (z, H(x,y,z)).',
        registryLawRu: 'Обмен пар гармонической четверки (a,b) ↔ (c,d)',
        registryLawEn: 'Pair exchange of harmonic quadruple (a,b) ↔ (c,d)',
        registryAnchorId: 'reg_harmonic_v4',
      },
      swapTrials,
      Boolean(swapBad),
      false,
      confirmTarget,
      swapBad
    )
  );

  // 4. Full Klein V₄ target schema (pruned deductively by Lean 4 theorem lean_harmonic_klein_v4!)
  let v4Trials = 0;
  let v4Bad: string | undefined;
  for (const [a, b, c, d] of triples) {
    const r1 = getH(b, a, d);
    const r2 = getH(c, d, a);
    const r3 = getH(d, c, b);
    if (r1 !== undefined && r2 !== undefined && r3 !== undefined) {
      if (r1 === c && r2 === b && r3 === a) v4Trials++;
      else v4Bad = `V₄(${a},${b};${c},${d})`;
    }
  }
  axioms.push(
    makeMode2Axiom(
      {
        id: 'h_klein_v4',
        kind: 'ternary_op',
        formula: '∀a,b,c,d (d=H(a,b,c) → H(b,a,d)=c ∧ H(c,d,a)=b ∧ H(d,c,b)=a)',
        latex: '\\forall a,b,c,d\\;\\bigl(d{=}H(a,b,c) \\to H(b,a,d){=}c \\land H(c,d,a){=}b \\land H(d,c,b){=}a\\bigr)',
        descRu: 'Инвариантность относительно четверной группы Клейна V₄ = {id, (12)(34), (13)(24), (14)(23)}.',
        descEn: 'Invariance under the Klein four-group V₄ = {id, (12)(34), (13)(24), (14)(23)}.',
        registryLawRu: 'Инвариантность четверной группы Клейна V₄',
        registryLawEn: 'Klein four-group V₄ invariance',
        registryAnchorId: 'reg_harmonic_v4',
      },
      v4Trials,
      Boolean(v4Bad),
      false,
      confirmTarget,
      v4Bad
    )
  );

  // 5. Contrast check: non-symmetric 2-3 swap ∀x,y,z H(x,y,z) = H(x,z,y) (refuted on CP^1!)
  let sym23Trials = 0;
  let sym23Bad: string | undefined;
  for (const [a, b, c, d] of triples) {
    const sw = getH(a, c, b);
    if (sw !== undefined) {
      if (sw === d) sym23Trials++;
      else sym23Bad = `H(${a},${b},${c})=${d}≠${sw}=H(${a},${c},${b})`;
    }
  }
  axioms.push(
    makeMode2Axiom(
      {
        id: 'mode2_h_sym23',
        kind: 'ternary_op',
        formula: '∀x,y,z  H(x, y, z) = H(x, z, y)',
        latex: '\\forall x,y,z\\;\\bigl(H(x,y,z) = H(x,z,y)\\bigr)',
        descRu: 'Полная перестановочность 2-го и 3-го аргументов (ложна для (a,b;c,d)=−1: дает λ=2 вместо −1).',
        descEn: 'Full 2nd–3rd slot symmetry (false for (a,b;c,d)=−1: yields cross-ratio λ=2 instead of −1).',
      },
      sym23Trials,
      Boolean(sym23Bad),
      false,
      confirmTarget,
      sym23Bad
    )
  );

  return axioms;
}

/**
 * Mode II-B (Binary Fallback): Bounded-depth equational law miner for non-associative
 * binary operations (such as Loop₈) where standard group axioms fail.
 */
export function synthesizeBinaryFallbackLaws(
  table: Map<string, string>,
  objs: string[],
  c0Sym: string | null,
  confirmTarget: number
): TheoryAxiomState[] {
  if (!c0Sym || objs.length === 0) return [];
  const axioms: TheoryAxiomState[] = [];

  // 1. Exponent 2 / Boolean self-inverse law: ∀x (x ⊕ x = c₀)
  let exp2Trials = 0;
  let exp2Bad: string | undefined;
  for (const x of objs) {
    const xx = table.get(`${x},${x}`);
    if (xx !== undefined) {
      if (xx === c0Sym) exp2Trials++;
      else exp2Bad = `${x}⊕${x}=${xx}≠c₀`;
    }
  }
  if (!exp2Bad && exp2Trials >= 3) {
    axioms.push(
      makeMode2Axiom(
        {
          id: 'mode2_bin_exp2',
          kind: 'mode2_synthesized',
          formula: '∀x  (x ⊕ x = c₀)',
          latex: '\\forall x\\;(x \\oplus x = c_0)',
          descRu: 'Синтезировано (Режим II): универсальное тождество показателя 2 (самообратимость каждого элемента).',
          descEn: 'Synthesized (Mode II): universal exponent-2 identity (every element is self-inverse).',
        },
        exp2Trials,
        false,
        exp2Trials >= Math.min(objs.length, 8),
        confirmTarget,
        `c₀=${c0Sym}, проверено ${exp2Trials}`
      )
    );
  }

  // 2. Short depth-2 self-cancellation identity: ∀x,y ((y ⊕ y) ⊕ x = x)
  let cancelTrials = 0;
  let cancelBad: string | undefined;
  for (const y of objs.slice(0, 8)) {
    const yy = table.get(`${y},${y}`);
    if (!yy) continue;
    for (const x of objs.slice(0, 8)) {
      const res = table.get(`${yy},${x}`);
      if (res !== undefined) {
        if (res === x) cancelTrials++;
        else cancelBad = `(${y}⊕${y})⊕${x}=${res}≠${x}`;
      }
    }
  }
  if (!cancelBad && cancelTrials >= 6) {
    axioms.push(
      makeMode2Axiom(
        {
          id: 'mode2_bin_self_cancel',
          kind: 'mode2_synthesized',
          formula: '∀x,y  ((y ⊕ y) ⊕ x = x)',
          latex: '\\forall x,y\\;\\bigl((y \\oplus y) \\oplus x = x\\bigr)',
          descRu: 'Синтезировано (Режим II): короткое тождество глубины 2 вне ассоциативности.',
          descEn: 'Synthesized (Mode II): short depth-2 identity valid without associativity.',
        },
        cancelTrials,
        false,
        false,
        confirmTarget,
        `проверено ${cancelTrials} пар`
      )
    );
  }

  return axioms;
}
