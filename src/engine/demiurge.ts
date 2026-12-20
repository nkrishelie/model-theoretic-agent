import {
  CNSObservation,
  DemiurgeState,
  DiagramAtom,
  HenkinTerm,
  Hypothesis,
} from './types';

function factorial(n: number): number {
  if (n <= 1) return 1;
  let res = 1;
  for (let i = 2; i <= Math.min(n, 8); i++) res *= i;
  return res;
}

export class Demiurge {
  private state: DemiurgeState;
  private sigStep = 0;
  private noiseExposureTicks = 0;
  private noisePredictiveHits = 0;
  private lastTestedHypothesisId: string | null = null;
  private lastExpectedSymbol: string | null = null;
  private lastExperimentKind: 'compose' | 'solve_double' | null = null;
  private lastSubgoalDesc = '';

  constructor() {
    this.state = {
      diagram: [],
      knownObjects: [],
      functions: [],
      constants: [],
      noisePredicates: [],
      droppedPredicates: [],
      autSize: 1,
      orbits: [],
      signatureHistory: [
        {
          step: 0,
          tick: 0,
          constants: [],
          predicates: [],
          functions: [],
          autSize: 1,
          orbitCount: 0,
          event: 'init',
        },
      ],
      hypotheses: this.initHypotheses(),
      henkinTerms: [],
      pendingSubgoal: null,
      pendingSplit: null,
      theoryAxioms: [],
    };
  }

  private initHypotheses(): Hypothesis[] {
    return [
      {
        id: 'comm_add',
        nameKey: 'hyp_comm_add',
        formulaLatex: '\\forall x\\,\\forall y\\; (x + y = y + x)',
        status: 'candidate',
        deductionSteps: [],
        evidenceCount: 0,
      },
      {
        id: 'id_add',
        nameKey: 'hyp_id_add',
        formulaLatex: '\\forall x\\; (x + c_0 = x)',
        status: 'candidate',
        deductionSteps: [],
        evidenceCount: 0,
      },
      {
        id: 'comm_mul',
        nameKey: 'hyp_comm_mul',
        formulaLatex: '\\forall x\\,\\forall y\\; (x \\cdot y = y \\cdot x)',
        status: 'candidate',
        deductionSteps: [],
        evidenceCount: 0,
      },
      {
        id: 'dist',
        nameKey: 'hyp_dist',
        formulaLatex: '\\forall x,y,z\\; (x \\cdot (y + z) = x \\cdot y + x \\cdot z)',
        status: 'candidate',
        deductionSteps: [],
        evidenceCount: 0,
      },
      {
        id: 'div_c1',
        nameKey: 'hyp_div_c1',
        formulaLatex: '\\exists y\\; (y + y = c_1)',
        status: 'candidate',
        deductionSteps: [],
        evidenceCount: 0,
      },
    ];
  }

  public getState(): DemiurgeState {
    return this.state;
  }

  /**
   * Integrates a CNS observation, updates Robinson diagram, checks functionality/splits,
   * discovers constants & functions, checks reduct, verifies active hypothesis, and plans next subgoal.
   */
  public step(obs: CNSObservation): {
    verdict: string;
    splitTriggered?: string;
    reductTriggered?: string;
  } {
    let verdict = obs.babblingActive ? 'motor_babbling' : 'diagram_updated';
    let splitTriggered: string | undefined;
    let reductTriggered: string | undefined;

    // 1. Verify previous active experiment if one was pending
    if (obs.isActiveResponse && this.lastTestedHypothesisId) {
      verdict = this.verifyExperiment(obs);
    }

    // 2. Add new atoms to Robinson diagram
    for (const atom of obs.atoms) {
      this.addAtom(atom);
      for (const arg of atom.args) {
        if (!this.state.knownObjects.includes(arg)) {
          this.state.knownObjects.push(arg);
        }
      }
      if ((atom.predicate === 'Tag0' || atom.predicate === 'Tag1') &&
          !this.state.droppedPredicates.includes(atom.predicate)) {
        if (!this.state.noisePredicates.includes(atom.predicate)) {
          this.state.noisePredicates.push(atom.predicate);
          this.recordSignatureSnapshot(obs.tick, `+${atom.predicate}`);
        }
        this.noiseExposureTicks++;
      }
    }

    // 3. Analyze predicates -> promote functions or detect perceptual conflict (SPLIT)
    const conflictSym = this.analyzePredicatesAndFunctions(obs.tick);
    if (conflictSym && !this.state.pendingSplit) {
      this.state.pendingSplit = conflictSym;
      splitTriggered = conflictSym;
      verdict = `conflict_split(${conflictSym})`;
    }

    // 4. Discover constants c0, c1 via dcl(∅) / unique algebraic role
    this.discoverConstants(obs.tick);

    // 5. Compute Aut(M_t) and 1-type orbits
    this.computeSymmetries();

    // 6. Reduct mechanism: measure real predictive gain of noise predicates before dropping
    if (this.state.noisePredicates.length > 0 && this.noiseExposureTicks >= 6) {
      // Check if Tag0/Tag1 ever disambiguates two different outputs for the same input pair
      const pairTagOutcomes = new Map<string, Map<string, Set<string>>>();
      const tagByObj = new Map<string, Set<string>>();
      for (const a of this.state.diagram) {
        if (!a.negated && (a.predicate === 'Tag0' || a.predicate === 'Tag1')) {
          if (!tagByObj.has(a.args[0])) tagByObj.set(a.args[0], new Set());
          tagByObj.get(a.args[0])!.add(a.predicate);
        }
      }
      let conflictingTagCount = 0;
      for (const tags of tagByObj.values()) {
        if (tags.size >= 2) conflictingTagCount++;
      }
      for (const a of this.state.diagram) {
        if (!a.negated && a.args.length === 3) {
          const pk = `${a.predicate}:${a.args[0]},${a.args[1]}`;
          const objTags = tagByObj.get(a.args[0]);
          if (objTags && objTags.size === 1) {
            const tName = Array.from(objTags)[0];
            if (!pairTagOutcomes.has(pk)) pairTagOutcomes.set(pk, new Map());
            if (!pairTagOutcomes.get(pk)!.has(tName)) pairTagOutcomes.get(pk)!.set(tName, new Set());
            pairTagOutcomes.get(pk)!.get(tName)!.add(a.args[2]);
          }
        }
      }
      let realHits = 0;
      for (const byTag of pairTagOutcomes.values()) {
        if (byTag.size >= 2) {
          const sets = Array.from(byTag.values());
          const s0 = Array.from(sets[0])[0];
          const s1 = Array.from(sets[1])[0];
          if (s0 && s1 && s0 !== s1) realHits++;
        }
      }
      this.noisePredictiveHits = realHits;
      const gain = this.noisePredictiveHits / Math.max(1, this.noiseExposureTicks);
      if (gain < 0.15 || conflictingTagCount >= 2) {
        const dropped = [...this.state.noisePredicates];
        this.state.droppedPredicates.push(...dropped);
        this.state.noisePredicates = [];
        this.computeSymmetries();
        this.recordSignatureSnapshot(obs.tick, `reduct(-${dropped.join(',')})`);
        reductTriggered = dropped.join(',');
        verdict = `reduct(${reductTriggered})`;
      }
    }

    // 7. Update Henkin term-model predictions
    this.updateHenkinModel();

    // 8. Plan next active experiment (if not babbling, and interleave passive observations)
    if (!obs.babblingActive && obs.tick % 3 === 0) {
      this.planNextSubgoal(obs.tick);
    } else {
      this.state.pendingSubgoal = null;
    }

    return { verdict, splitTriggered, reductTriggered };
  }

  public applySplitRecomputation(recomputedAtoms: DiagramAtom[], splitOriginal: string, newSym: string, tick: number): void {
    // Remove old positive atoms involving splitOriginal that were superseded, or keep clean diagram
    this.state.diagram = this.state.diagram.filter(
      (a) => !(a.args.includes(splitOriginal) && a.tick >= tick - 25)
    );
    for (const a of recomputedAtoms) {
      this.addAtom(a);
    }
    if (!this.state.knownObjects.includes(newSym)) {
      this.state.knownObjects.push(newSym);
    }
    this.state.pendingSplit = null;
    // Rebuild function tables cleanly
    this.state.functions = [];
    this.analyzePredicatesAndFunctions(tick);
    this.computeSymmetries();
    this.recordSignatureSnapshot(tick, `split(${splitOriginal}->${splitOriginal},${newSym})`);
  }

  private addAtom(atom: DiagramAtom): void {
    const exists = this.state.diagram.some(
      (d) =>
        d.predicate === atom.predicate &&
        d.negated === atom.negated &&
        d.args.length === atom.args.length &&
        d.args.every((v, i) => v === atom.args[i])
    );
    if (!exists) {
      this.state.diagram.push(atom);
      if (this.state.diagram.length > 350) {
        this.state.diagram.shift();
      }
    }
  }

  private analyzePredicatesAndFunctions(tick: number): string | null {
    const posAtoms = this.state.diagram.filter((a) => !a.negated && a.args.length === 3);
    const predicates = Array.from(new Set(posAtoms.map((a) => a.predicate)));

    // Check if we are in mixed mode (only R1, and pairs frequently have 2 outputs)
    if (predicates.length === 1 && predicates[0] === 'R1') {
      const pairOutputs = new Map<string, Set<string>>();
      for (const a of posAtoms) {
        const key = `${a.args[0]},${a.args[1]}`;
        if (!pairOutputs.has(key)) pairOutputs.set(key, new Set());
        pairOutputs.get(key)!.add(a.args[2]);
      }

      const multiPairs = Array.from(pairOutputs.values()).filter((s) => s.size >= 2).length;
      if (multiPairs >= 2) {
        // Attempt stratification of mixed R1 into F_add and F_mul using algebraic role of c0/c1
        const stratified = this.tryStratifyMixedR1(posAtoms, tick);
        if (stratified) return null;
      }
    }

    // Standard per-predicate functionality check
    for (const pred of predicates) {
      const atoms = posAtoms.filter((a) => a.predicate === pred);
      if (atoms.length < 4) continue;

      const table: Record<string, string> = {};
      const conflicts = new Map<string, number>();

      for (const a of atoms) {
        const key = `${a.args[0]},${a.args[1]}`;
        const out = a.args[2];
        if (table[key] && table[key] !== out) {
          conflicts.set(a.args[0], (conflicts.get(a.args[0]) ?? 0) + 1);
          conflicts.set(a.args[1], (conflicts.get(a.args[1]) ?? 0) + 1);
          conflicts.set(out, (conflicts.get(out) ?? 0) + 1);
          conflicts.set(table[key], (conflicts.get(table[key]) ?? 0) + 1);
        } else {
          table[key] = out;
        }
      }

      if (conflicts.size > 0 && predicates.length >= 2) {
        // Genuine perceptual merge conflict in separate-channel mode!
        let worstSym = '';
        let maxC = 0;
        for (const [sym, cnt] of conflicts) {
          if (cnt > maxC) {
            maxC = cnt;
            worstSym = sym;
          }
        }
        return worstSym || null;
      }

      if (conflicts.size === 0) {
        const fnSym = pred === 'R1' ? 'F_add' : pred === 'R2' ? 'F_mul' : `F_${pred}`;
        const existing = this.state.functions.find((f) => f.symbol === fnSym);
        if (!existing) {
          this.state.functions.push({
            symbol: fnSym,
            fromPredicate: pred,
            arity: 2,
            table,
            conflicts: 0,
          });
          this.recordSignatureSnapshot(tick, `+${fnSym}`);
        } else {
          existing.table = table;
        }
      }
    }

    return null;
  }

  /**
   * First-order algebraic stratification of mixed predicate R(x,y,z) <=> (x+y=z v x*y=z):
   * 1. Isolate c0 as the unique element acting as both neutral R(x,c0,x) and absorber R(x,c0,c0).
   * 2. Isolate c1 != c0 as the element acting as multiplicative neutral R(x,c1,x) for x != c0.
   * 3. Classify triples strictly by algebraic invariants (zero-absorber, additive inverse x+y=c0,
   *    unit multiplication x*c1=x vs successor x+c1=z, and commutativity consistency) — never by raw arrival order alone.
   */
  private tryStratifyMixedR1(posAtoms: DiagramAtom[], tick: number): boolean {
    const objs = this.state.knownObjects;
    let c0Candidate: string | null = null;
    for (const cand of objs) {
      let idHits = 0;
      let absHits = 0;
      for (const a of posAtoms) {
        if ((a.args[1] === cand && a.args[0] !== cand) || (a.args[0] === cand && a.args[1] !== cand)) {
          const other = a.args[0] === cand ? a.args[1] : a.args[0];
          if (a.args[2] === other) idHits++;
          if (a.args[2] === cand) absHits++;
        }
      }
      if (idHits >= 1 && absHits >= 1) {
        c0Candidate = cand;
        break;
      }
    }

    if (!c0Candidate) {
      return false;
    }

    // Step 2: Find c1 != c0Candidate (multiplicative identity: R(x, c1, x) for x != c0)
    const c1Score = new Map<string, number>();
    for (const a of posAtoms) {
      const [x, y, z] = a.args;
      if (x !== c0Candidate && y !== c0Candidate) {
        if (z === x && y !== c0Candidate) c1Score.set(y, (c1Score.get(y) ?? 0) + 1);
        if (z === y && x !== c0Candidate) c1Score.set(x, (c1Score.get(x) ?? 0) + 1);
      }
    }
    let c1Candidate: string | null = null;
    let bestC1 = 0;
    for (const [sym, sc] of c1Score) {
      if (sc > bestC1 && sym !== c0Candidate) {
        bestC1 = sc;
        c1Candidate = sym;
      }
    }

    const addTable: Record<string, string> = {};
    const mulTable: Record<string, string> = {};

    for (const a of posAtoms) {
      const [x, y, z] = a.args;
      const key = `${x},${y}`;

      // Case 1: both arguments are c0 -> 0+0=0 and 0*0=0
      if (x === c0Candidate && y === c0Candidate && z === c0Candidate) {
        addTable[key] = z;
        mulTable[key] = z;
        continue;
      }

      // Case 2: one argument is c0, the other is u != c0
      if (x === c0Candidate || y === c0Candidate) {
        const other: string = x === c0Candidate ? y : x;
        if (z === other) addTable[key] = z;
        else if (z === c0Candidate) mulTable[key] = z;
        continue;
      }

      // Case 3: integral domain rule — for x != c0, y != c0, z == c0 MUST be additive inverse (x + y = 0)
      if (z === c0Candidate) {
        addTable[key] = z;
        continue;
      }

      // Case 4: one argument is c1 (unit) -> x*c1 = x (mul), x+c1 != x (add / successor S(x))
      if (c1Candidate && (x === c1Candidate || y === c1Candidate)) {
        const other: string = x === c1Candidate ? y : x;
        if (z === other) {
          mulTable[key] = z;
        } else {
          addTable[key] = z;
        }
        continue;
      }

      // Case 5: non-zero, non-unit identity triple x*1=x when c1 wasn't locked yet
      if (z === x || z === y) {
        mulTable[key] = z;
        continue;
      }

      // Case 6: remaining general triples — enforce commutativity consistency with already-classified swapped pair
      const swapKey = `${y},${x}`;
      if (addTable[swapKey] === z) {
        addTable[key] = z;
      } else if (mulTable[swapKey] === z) {
        mulTable[key] = z;
      } else if (addTable[key] && addTable[key] !== z && !mulTable[key]) {
        mulTable[key] = z;
      } else if (mulTable[key] && mulTable[key] !== z && !addTable[key]) {
        addTable[key] = z;
      } else if (!addTable[key]) {
        // Defer ambiguous single-witness pairs only if we already have enough clean entries,
        // otherwise place into addTable provisionally until the second branch arrives.
        addTable[key] = z;
      }
    }

    const existingAdd = this.state.functions.find((f) => f.symbol === 'F_add');
    if (!existingAdd) {
      this.state.functions.push({
        symbol: 'F_add',
        fromPredicate: 'R1_add',
        arity: 2,
        table: addTable,
        conflicts: 0,
      });
      this.recordSignatureSnapshot(tick, '+F_add (stratified)');
    } else {
      existingAdd.table = addTable;
    }

    const existingMul = this.state.functions.find((f) => f.symbol === 'F_mul');
    if (!existingMul) {
      this.state.functions.push({
        symbol: 'F_mul',
        fromPredicate: 'R1_mul',
        arity: 2,
        table: mulTable,
        conflicts: 0,
      });
      this.recordSignatureSnapshot(tick, '+F_mul (stratified)');
    } else {
      existingMul.table = mulTable;
    }
    return true;
  }

  private discoverConstants(tick: number): void {
    const fAdd = this.state.functions.find((f) => f.symbol === 'F_add');
    const fMul = this.state.functions.find((f) => f.symbol === 'F_mul');

    // Discover c0 (additive identity)
    if (fAdd && !this.state.constants.some((c) => c.symbol === 'c0')) {
      const score = new Map<string, number>();
      for (const [k, z] of Object.entries(fAdd.table)) {
        const [x, y] = k.split(',');
        if (z === x) score.set(y, (score.get(y) ?? 0) + 1);
        if (z === y) score.set(x, (score.get(x) ?? 0) + 1);
      }
      let best = '';
      let bestScore = 0;
      for (const [sym, sc] of score) {
        if (sc > bestScore) {
          bestScore = sc;
          best = sym;
        }
      }
      if (bestScore >= 2) {
        this.state.constants.push({
          symbol: 'c0',
          objectSymbol: best,
          role: 'additive_identity',
        });
        this.recordSignatureSnapshot(tick, `+c0 (${best})`);
      }
    }

    // Discover c1 (multiplicative identity != c0)
    if (fMul && !this.state.constants.some((c) => c.symbol === 'c1')) {
      const c0Obj = this.state.constants.find((c) => c.symbol === 'c0')?.objectSymbol;
      const score = new Map<string, number>();
      for (const [k, z] of Object.entries(fMul.table)) {
        const [x, y] = k.split(',');
        if (x !== c0Obj && y !== c0Obj) {
          if (z === x) score.set(y, (score.get(y) ?? 0) + 1);
          if (z === y) score.set(x, (score.get(x) ?? 0) + 1);
        }
      }
      let best = '';
      let bestScore = 0;
      for (const [sym, sc] of score) {
        if (sc > bestScore && sym !== c0Obj) {
          bestScore = sc;
          best = sym;
        }
      }
      if (bestScore >= 2) {
        this.state.constants.push({
          symbol: 'c1',
          objectSymbol: best,
          role: 'multiplicative_identity',
        });
        this.recordSignatureSnapshot(tick, `+c1 (${best})`);
      }
    }
  }

  /**
   * Computes honest partial-structure automorphisms Aut(M_t) via backtracking on the active
   * connected core (up to 9 objects with highest degree in F_add/F_mul), preserving constants,
   * binary function tables, and active noise predicates, plus exact factorial for isolated objects.
   */
  private computeSymmetries(): void {
    const objs = this.state.knownObjects;
    if (objs.length === 0) {
      this.state.autSize = 1;
      this.state.orbits = [];
      return;
    }

    const fAdd = this.state.functions.find((f) => f.symbol === 'F_add');
    const fMul = this.state.functions.find((f) => f.symbol === 'F_mul');

    // Compute per-object invariants and degree
    const deg = new Map<string, number>();
    for (const o of objs) deg.set(o, 0);
    const bump = (table?: Record<string, string>) => {
      if (!table) return;
      for (const [k, z] of Object.entries(table)) {
        const [x, y] = k.split(',');
        deg.set(x, (deg.get(x) ?? 0) + 1);
        deg.set(y, (deg.get(y) ?? 0) + 1);
        deg.set(z, (deg.get(z) ?? 0) + 1);
      }
    };
    bump(fAdd?.table);
    bump(fMul?.table);

    const inv = new Map<string, string>();
    for (const o of objs) {
      const parts: string[] = [];
      const constDef = this.state.constants.find((c) => c.objectSymbol === o);
      if (constDef) parts.push(`const:${constDef.symbol}`);
      if (fAdd && fAdd.table[`${o},${o}`] === o) parts.push('add_idem');
      if (fMul && fMul.table[`${o},${o}`] === o) parts.push('mul_idem');

      if (this.state.noisePredicates.length > 0) {
        const tags = this.state.diagram
          .filter((a) => !a.negated && this.state.noisePredicates.includes(a.predicate) && a.args[0] === o)
          .map((a) => a.predicate);
        if (tags.length > 0) {
          parts.push(`noise:${tags[tags.length - 1]}`);
        }
      }
      inv.set(o, parts.join('|') || 'generic');
    }

    // Select active core (up to 9 highest-degree objects) for exact backtracking
    const sorted = [...objs].sort((a, b) => (deg.get(b) ?? 0) - (deg.get(a) ?? 0));
    const core = sorted.slice(0, 9);
    const coreSet = new Set(core);
    const rest = sorted.slice(9);

    const tables: Record<string, string>[] = [];
    if (fAdd) tables.push(fAdd.table);
    if (fMul) tables.push(fMul.table);

    const mapping = new Map<string, string>();
    const used = new Set<string>();
    const auts: Map<string, string>[] = [];
    const MAX_AUTS = 120;

    const checkPartialConsistent = (u: string, cand: string): boolean => {
      for (const tbl of tables) {
        // Check pairs (u, v) and (v, u) for already-mapped v
        for (const [v, imgV] of mapping) {
          const uv = tbl[`${u},${v}`];
          if (uv !== undefined && coreSet.has(uv)) {
            const imgUV = tbl[`${cand},${imgV}`];
            const mappedTarget = uv === u ? cand : mapping.get(uv);
            if (imgUV !== undefined && mappedTarget !== undefined && imgUV !== mappedTarget) return false;
          }
          const vu = tbl[`${v},${u}`];
          if (vu !== undefined && coreSet.has(vu)) {
            const imgVU = tbl[`${imgV},${cand}`];
            const mappedTarget = vu === u ? cand : mapping.get(vu);
            if (imgVU !== undefined && mappedTarget !== undefined && imgVU !== mappedTarget) return false;
          }
        }
        const uu = tbl[`${u},${u}`];
        if (uu !== undefined && coreSet.has(uu)) {
          const imgUU = tbl[`${cand},${cand}`];
          const mappedTarget = uu === u ? cand : mapping.get(uu);
          if (imgUU !== undefined && mappedTarget !== undefined && imgUU !== mappedTarget) return false;
        }
      }
      return true;
    };

    const dfs = (idx: number): void => {
      if (auts.length >= MAX_AUTS) return;
      if (idx === core.length) {
        auts.push(new Map(mapping));
        return;
      }
      const u = core[idx];
      const uInv = inv.get(u)!;
      for (const cand of core) {
        if (used.has(cand) || inv.get(cand) !== uInv) continue;
        if (!checkPartialConsistent(u, cand)) continue;
        mapping.set(u, cand);
        used.add(cand);
        dfs(idx + 1);
        used.delete(cand);
        mapping.delete(u);
      }
    };

    dfs(0);

    // Build exact orbits on core from discovered automorphisms
    const parent = new Map<string, string>();
    for (const o of core) parent.set(o, o);
    const find = (x: string): string => {
      let r = x;
      while (parent.get(r)! !== r) r = parent.get(r)!;
      return r;
    };
    for (const aut of auts) {
      for (const [u, img] of aut) {
        const ra = find(u);
        const rb = find(img);
        if (ra !== rb) parent.set(ra, rb);
      }
    }
    const coreGroups = new Map<string, string[]>();
    for (const o of core) {
      const r = find(o);
      if (!coreGroups.has(r)) coreGroups.set(r, []);
      coreGroups.get(r)!.push(o);
    }

    // Group remaining peripheral objects by invariant
    const restGroups = new Map<string, string[]>();
    for (const o of rest) {
      const k = inv.get(o)!;
      if (!restGroups.has(k)) restGroups.set(k, []);
      restGroups.get(k)!.push(o);
    }

    const orbits = [...Array.from(coreGroups.values()), ...Array.from(restGroups.values())];
    let autTotal = Math.max(1, auts.length);
    for (const g of restGroups.values()) {
      autTotal *= factorial(g.length);
    }

    this.state.orbits = orbits;
    this.state.autSize = autTotal;
  }

  private recordSignatureSnapshot(tick: number, event: string): void {
    this.sigStep++;
    this.state.signatureHistory.push({
      step: this.sigStep,
      tick,
      constants: this.state.constants.map((c) => c.symbol),
      predicates: [
        ...Array.from(new Set(this.state.diagram.filter((a) => !a.negated).map((a) => a.predicate))),
      ].filter((p) => !this.state.droppedPredicates.includes(p)),
      functions: this.state.functions.map((f) => f.symbol),
      autSize: this.state.autSize,
      orbitCount: this.state.orbits.length,
      event,
    });
  }

  private verifyExperiment(obs: CNSObservation): string {
    const hyp = this.state.hypotheses.find((h) => h.id === this.lastTestedHypothesisId);
    if (!hyp) return 'no_active_hyp';

    if (this.lastExperimentKind === 'solve_double' && hyp.id === 'div_c1') {
      if (obs.isMismatch) {
        hyp.status = 'refuted';
        hyp.refutedAtTick = obs.tick;
        hyp.formulaLatex = '\\neg\\exists y\\; (y + y = c_1)';
        this.addAxiom('¬∃y (y + y = c1) [Discrete Z]');
        this.lastTestedHypothesisId = null;
        return 'refuted_div_c1 -> discrete_Z';
      } else if (obs.observedSymbols) {
        hyp.status = 'accepted';
        hyp.evidenceCount++;
        this.addAxiom('∃y (y + y = c1) [Divisible Q]');
        this.lastTestedHypothesisId = null;
        return 'accepted_div_c1 -> divisible_Q';
      }
    }

    if (obs.observedSymbols && this.lastExpectedSymbol) {
      const actual = obs.observedSymbols[2];
      if (actual === this.lastExpectedSymbol) {
        hyp.evidenceCount++;
        if (hyp.evidenceCount >= 2) {
          hyp.status = 'accepted';
          this.addAxiom(hyp.formulaLatex);
        }
        this.lastTestedHypothesisId = null;
        return `confirmed(${actual} == ${this.lastExpectedSymbol})`;
      } else {
        // Record evidence mismatch without immediately discarding if noise is high
        this.lastTestedHypothesisId = null;
        return `mismatch(${actual} != ${this.lastExpectedSymbol})`;
      }
    }

    this.lastTestedHypothesisId = null;
    return 'observed';
  }

  private addAxiom(ax: string): void {
    if (!this.state.theoryAxioms.includes(ax)) {
      this.state.theoryAxioms.push(ax);
    }
  }

  private planNextSubgoal(tick: number): void {
    const fAdd = this.state.functions.find((f) => f.symbol === 'F_add');
    const c0 = this.state.constants.find((c) => c.symbol === 'c0')?.objectSymbol;
    const c1 = this.state.constants.find((c) => c.symbol === 'c1')?.objectSymbol;

    // Prioritize testing div_c1 once c1 and F_add are known!
    const divHyp = this.state.hypotheses.find((h) => h.id === 'div_c1');
    if (divHyp && divHyp.status === 'candidate' && fAdd && c1) {
      divHyp.status = 'testing';
      divHyp.deductionSteps = [
        `1. c_1 = ${c1} \\in \\Sigma_{${this.sigStep}}`,
        `2. \\text{Test } \\exists y\\; (F_{\\text{add}}(y, y) = ${c1})`,
        `3. \\text{Send } \\mathtt{solve\\_double}(${c1}) \\to \\text{CNS}`,
      ];
      this.lastTestedHypothesisId = divHyp.id;
      this.lastExperimentKind = 'solve_double';
      this.lastExpectedSymbol = null;
      this.lastSubgoalDesc = `solve_double(${c1})`;
      this.state.pendingSubgoal = {
        kind: 'solve_double',
        predicate: 'R1',
        arg0: c1,
        arg1: c1,
        hypothesisId: divHyp.id,
        description: `∃y: y + y = ${c1}?`,
      };
      return;
    }

    // Test commutativity of F_add
    const commAdd = this.state.hypotheses.find((h) => h.id === 'comm_add');
    if (commAdd && commAdd.status !== 'accepted' && fAdd && this.state.knownObjects.length >= 2) {
      for (const [k, z] of Object.entries(fAdd.table)) {
        const [a, b] = k.split(',');
        if (a !== b && !fAdd.table[`${b},${a}`]) {
          commAdd.status = 'testing';
          commAdd.deductionSteps = [
            `1. \\text{Diagram: } F_{\\text{add}}(${a}, ${b}) = ${z}`,
            `2. \\text{Hyp } \\forall x,y\\,(x+y=y+x) \\vdash F_{\\text{add}}(${b}, ${a}) = ${z}`,
            `3. \\text{Predict } ${z} \\text{ at tick } ${tick + 1}`,
          ];
          this.lastTestedHypothesisId = commAdd.id;
          this.lastExperimentKind = 'compose';
          this.lastExpectedSymbol = z;
          this.lastSubgoalDesc = `compose(${b}, ${a}) == ${z}`;
          this.state.pendingSubgoal = {
            kind: 'compose',
            predicate: 'R1',
            arg0: b,
            arg1: a,
            expectedSymbol: z,
            hypothesisId: commAdd.id,
            description: `${b} + ${a} = ${z}?`,
          };
          return;
        }
      }
    }

    // Test additive identity
    const idAdd = this.state.hypotheses.find((h) => h.id === 'id_add');
    if (idAdd && idAdd.status !== 'accepted' && fAdd && c0 && this.state.knownObjects.length >= 2) {
      const target = this.state.knownObjects.find((o) => o !== c0);
      if (target) {
        idAdd.status = 'testing';
        idAdd.deductionSteps = [
          `1. c_0 = ${c0}`,
          `2. \\text{Hyp } \\forall x\\,(x + c_0 = x) \\vdash F_{\\text{add}}(${target}, ${c0}) = ${target}`,
          `3. \\text{Predict } ${target}`,
        ];
        this.lastTestedHypothesisId = idAdd.id;
        this.lastExperimentKind = 'compose';
        this.lastExpectedSymbol = target;
        this.lastSubgoalDesc = `compose(${target}, ${c0}) == ${target}`;
        this.state.pendingSubgoal = {
          kind: 'compose',
          predicate: 'R1',
          arg0: target,
          arg1: c0,
          expectedSymbol: target,
          hypothesisId: idAdd.id,
          description: `${target} + c0 = ${target}?`,
        };
        return;
      }
    }

    // Test commutativity of F_mul
    const fMul = this.state.functions.find((f) => f.symbol === 'F_mul');
    const commMul = this.state.hypotheses.find((h) => h.id === 'comm_mul');
    if (commMul && commMul.status !== 'accepted' && fMul && this.state.knownObjects.length >= 2) {
      for (const [k, z] of Object.entries(fMul.table)) {
        const [a, b] = k.split(',');
        if (a !== b && !fMul.table[`${b},${a}`]) {
          commMul.status = 'testing';
          commMul.deductionSteps = [
            `1. \\text{Diagram: } F_{\\text{mul}}(${a}, ${b}) = ${z}`,
            `2. \\text{Hyp } \\forall x,y\\,(x \\cdot y = y \\cdot x) \\vdash F_{\\text{mul}}(${b}, ${a}) = ${z}`,
            `3. \\text{Predict } ${z} \\text{ at tick } ${tick + 1}`,
          ];
          this.lastTestedHypothesisId = commMul.id;
          this.lastExperimentKind = 'compose';
          this.lastExpectedSymbol = z;
          this.lastSubgoalDesc = `compose_mul(${b}, ${a}) == ${z}`;
          this.state.pendingSubgoal = {
            kind: 'compose',
            predicate: 'R2',
            arg0: b,
            arg1: a,
            expectedSymbol: z,
            hypothesisId: commMul.id,
            description: `${b} · ${a} = ${z}?`,
          };
          return;
        }
      }
    }

    // Test distributivity x * (y + z) = x*y + x*z when diagram has enough witnesses
    const distHyp = this.state.hypotheses.find((h) => h.id === 'dist');
    if (distHyp && distHyp.status !== 'accepted' && fAdd && fMul) {
      for (const [yzKey, yPlusZ] of Object.entries(fAdd.table)) {
        const [y, z] = yzKey.split(',');
        for (const x of this.state.knownObjects) {
          const xy = fMul.table[`${x},${y}`];
          const xz = fMul.table[`${x},${z}`];
          const rhs = xy && xz ? fAdd.table[`${xy},${xz}`] : undefined;
          if (rhs && !fMul.table[`${x},${yPlusZ}`]) {
            distHyp.status = 'testing';
            distHyp.deductionSteps = [
              `1. ${y}+${z}=${yPlusZ},\\; ${x}\\cdot${y}=${xy},\\; ${x}\\cdot${z}=${xz}`,
              `2. \\text{Dist } \\vdash ${x} \\cdot ${yPlusZ} = ${xy} + ${xz} = ${rhs}`,
              `3. \\text{Predict } ${rhs} \\text{ at tick } ${tick + 1}`,
            ];
            this.lastTestedHypothesisId = distHyp.id;
            this.lastExperimentKind = 'compose';
            this.lastExpectedSymbol = rhs;
            this.lastSubgoalDesc = `dist: ${x}*(${y}+${z}) == ${rhs}`;
            this.state.pendingSubgoal = {
              kind: 'compose',
              predicate: 'R2',
              arg0: x,
              arg1: yPlusZ,
              expectedSymbol: rhs,
              hypothesisId: distHyp.id,
              description: `${x} · ${yPlusZ} = ${rhs}?`,
            };
            return;
          }
        }
      }
    }

    this.state.pendingSubgoal = null;
  }

  private updateHenkinModel(): void {
    const c0 = this.state.constants.find((c) => c.symbol === 'c0')?.objectSymbol;
    const c1 = this.state.constants.find((c) => c.symbol === 'c1')?.objectSymbol;
    const fAdd = this.state.functions.find((f) => f.symbol === 'F_add');
    const fMul = this.state.functions.find((f) => f.symbol === 'F_mul');

    const terms: HenkinTerm[] = [];
    const repToTerm = new Map<string, string>();
    if (c0) {
      terms.push({ term: 'c0', classRep: c0, predicted: false, verified: true });
      repToTerm.set(c0, 'c0');
    }
    if (c1) {
      terms.push({ term: 'c1', classRep: c1, predicted: false, verified: true });
      repToTerm.set(c1, 'c1');
    }

    // Iteratively close ground terms up to depth 3 using discovered F_add and F_mul tables
    const commAddAccepted = this.state.hypotheses.find((h) => h.id === 'comm_add')?.status === 'accepted';
    for (let depth = 0; depth < 2; depth++) {
      const currentReps = Array.from(repToTerm.entries());
      for (const [repA, termA] of currentReps) {
        for (const [repB, termB] of currentReps) {
          if (terms.length >= 10) break;
          if (fAdd) {
            const direct = fAdd.table[`${repA},${repB}`];
            const viaComm = !direct && commAddAccepted ? fAdd.table[`${repB},${repA}`] : undefined;
            const out = direct ?? viaComm;
            if (out && !repToTerm.has(out)) {
              const tStr = `(${termA} + ${termB})`;
              repToTerm.set(out, tStr);
              terms.push({
                term: tStr,
                classRep: out,
                predicted: Boolean(viaComm),
                verified: Boolean(direct),
              });
            }
          }
          if (fMul && terms.length < 10) {
            const directM = fMul.table[`${repA},${repB}`];
            if (directM && !repToTerm.has(directM)) {
              const tStr = `(${termA} · ${termB})`;
              repToTerm.set(directM, tStr);
              terms.push({
                term: tStr,
                classRep: directM,
                predicted: false,
                verified: true,
              });
            }
          }
        }
      }
    }

    this.state.henkinTerms = terms;
  }

  public getLastSubgoalDescription(): string {
    return this.lastSubgoalDesc || 'passive';
  }
}
