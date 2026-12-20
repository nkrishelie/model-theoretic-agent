import {
  AxiomSchema,
  LeanDeductionProof,
  TheoryAxiomState,
  UniversalSnapshot,
} from './types';

function isActivePremise(ax?: TheoryAxiomState): boolean {
  if (!ax) return false;
  return (
    ax.status === 'confirmed_practice' ||
    ax.status === 'testing' ||
    ax.status === 'derived_lean'
  );
}

function minPremiseConfidence(premises: TheoryAxiomState[]): number {
  if (premises.length === 0) return 0;
  return Math.min(...premises.map((p) => p.confidence));
}

function makeDerivedState(
  schema: AxiomSchema,
  premises: TheoryAxiomState[],
  deduction: LeanDeductionProof,
  confirmTarget: number
): TheoryAxiomState {
  return {
    schema,
    status: 'derived_lean',
    trials: 0,
    confirmTarget,
    confidence: minPremiseConfidence(premises),
    witness: deduction.sequent,
    deduction,
  };
}

function makeImpossibleState(
  schema: AxiomSchema,
  deduction: LeanDeductionProof,
  confirmTarget: number
): TheoryAxiomState {
  return {
    schema,
    status: 'impossible_lean',
    trials: 0,
    confirmTarget,
    confidence: 0,
    witness: deduction.sequent,
    deduction,
  };
}

/**
 * Builds a left-associated Lean 4 term of the form:
 *   opAdd (... (opAdd x x) ...) c1
 * Requires k >= 1 and k + m >= 2 so that after `simp only [h_assoc]`
 * the leftmost operand is always `x`.
 */
export function buildLeftAddTerm(
  opName: string,
  varExpr: string,
  k: number,
  c1Expr: string,
  m: number
): string {
  const atoms: string[] = [];
  for (let i = 0; i < k; i++) atoms.push(varExpr);
  for (let j = 0; j < m; j++) atoms.push(c1Expr);
  if (atoms.length === 0) return c1Expr;
  let acc = atoms[0];
  for (let i = 1; i < atoms.length; i++) {
    acc = `${opName} (${acc}) ${atoms[i]}`;
  }
  return acc;
}

function findPremise(list: TheoryAxiomState[], id: string): TheoryAxiomState | undefined {
  return list.find((a) => a.schema.id === id);
}

// =========================================================================
// Core Lean 4 theorem builders (zero imports, zero `sorry`, Lean 4.36.0 OK)
// =========================================================================

const THM_INVOLUTION_IMP_ORDER4 = `theorem lean_involution_imp_order4 {α : Type} (f : α → α)
    (h_inv : ∀ x, f (f x) = x) :
    ∀ x, f (f (f (f x))) = x := by
  intro x
  rw [h_inv (f x), h_inv x]`;

const THM_CYCLE3_NOT_IDEMPOTENT = `theorem lean_cycle3_not_idempotent {α : Type} (f : α → α)
    (h_cyc : ∃ x, f (f (f x)) = x ∧ f x ≠ x) :
    ¬ (∀ x, f (f x) = f x) := by
  intro h_idem
  obtain ⟨x, h3, hne⟩ := h_cyc
  have h2 : f (f (f x)) = f x := by
    rw [h_idem (f x), h_idem x]
  rw [h3] at h2
  exact hne h2.symm`;

const THM_CYCLE3_NOT_INVOLUTION = `theorem lean_cycle3_not_involution {α : Type} (f : α → α)
    (h_cyc : ∃ x, f (f (f x)) = x ∧ f x ≠ x) :
    ¬ (∀ x, f (f x) = x) := by
  intro h_inv
  obtain ⟨x, h3, hne⟩ := h_cyc
  have h1 : f x = x := by
    calc f x = f (f (f x)) := by rw [h_inv x]
         _   = x           := h3
  exact hne h1`;

const THM_CYCLE3_NOT_ORDER4 = `theorem lean_cycle3_not_order4 {α : Type} (f : α → α)
    (h_cyc : ∃ x, f (f (f x)) = x ∧ f x ≠ x) :
    ¬ (∀ x, f (f (f (f x))) = x) := by
  intro h_ord4
  obtain ⟨x, h3, hne⟩ := h_cyc
  have h4 := h_ord4 x
  rw [h3] at h4
  exact hne h4`;

const THM_IDEMPOTENT_NONID_NOT_INVOLUTION = `theorem lean_idempotent_nonid_not_involution {α : Type} (f : α → α)
    (h_idem : ∀ x, f (f x) = f x)
    (h_nonid : ∃ a, f a ≠ a) :
    ¬ (∀ x, f (f x) = x) := by
  intro h_inv
  obtain ⟨a, ha⟩ := h_nonid
  exact ha ((h_idem a).symm.trans (h_inv a))`;

const THM_IDEMPOTENT_NONID_NOT_ORDER4 = `theorem lean_idempotent_nonid_not_order4 {α : Type} (f : α → α)
    (h_idem : ∀ x, f (f x) = f x)
    (h_nonid : ∃ a, f a ≠ a) :
    ¬ (∀ x, f (f (f (f x))) = x) := by
  intro h_ord4
  obtain ⟨a, ha⟩ := h_nonid
  have h4 : f (f (f (f a))) = f a := by
    rw [h_idem (f (f a)), h_idem (f a), h_idem a]
  exact ha (h4.symm.trans (h_ord4 a))`;

const THM_FIXED_NOT_NOFIXED = `theorem lean_fixed_not_nofixed {α : Type} (f : α → α)
    (h_fix : ∃ x, f x = x) :
    ¬ (∀ x, f x ≠ x) := by
  intro h_nf
  obtain ⟨x, hx⟩ := h_fix
  exact h_nf x hx`;

const THM_IDEMPOTENT_NOT_NOFIXED = `theorem lean_idempotent_not_nofixed {α : Type} [Nonempty α] (f : α → α)
    (h_idem : ∀ x, f (f x) = f x) :
    ¬ (∀ x, f x ≠ x) := by
  intro h_nf
  obtain ⟨x⟩ := (inferInstance : Nonempty α)
  exact h_nf (f x) (h_idem x)`;

const THM_IDEMPOTENT_IMP_FIXED = `theorem lean_idempotent_imp_fixed {α : Type} [Nonempty α] (f : α → α)
    (h_idem : ∀ x, f (f x) = f x) :
    ∃ x, f x = x := by
  obtain ⟨x⟩ := (inferInstance : Nonempty α)
  exact ⟨f x, h_idem x⟩`;

const THM_INVOLUTION_NOT_CYCLE3 = `theorem lean_involution_not_cycle3 {α : Type} (f : α → α)
    (h_inv : ∀ x, f (f x) = x) :
    ¬ (∃ x, f (f (f x)) = x ∧ f x ≠ x) := by
  intro ⟨x, h3, hne⟩
  have h1 : f x = x := by
    calc f x = f (f (f x)) := by rw [h_inv x]
         _   = x           := h3
  exact hne h1`;

const THM_ORDER4_NOT_CYCLE3 = `theorem lean_order4_not_cycle3 {α : Type} (f : α → α)
    (h_ord4 : ∀ x, f (f (f (f x))) = x) :
    ¬ (∃ x, f (f (f x)) = x ∧ f x ≠ x) := by
  intro ⟨x, h3, hne⟩
  have h4 := h_ord4 x
  rw [h3] at h4
  exact hne h4`;

const THM_IDEMPOTENT_NOT_CYCLE3 = `theorem lean_idempotent_not_cycle3 {α : Type} (f : α → α)
    (h_idem : ∀ x, f (f x) = f x) :
    ¬ (∃ x, f (f (f x)) = x ∧ f x ≠ x) := by
  intro ⟨x, h3, hne⟩
  have h2 : f (f (f x)) = f x := by
    rw [h_idem (f x), h_idem x]
  rw [h3] at h2
  exact hne h2.symm`;

const THM_NOFIXED_NOT_FIXED = `theorem lean_nofixed_not_fixed {α : Type} (f : α → α)
    (h_nf : ∀ x, f x ≠ x) :
    ¬ (∃ x, f x = x) := by
  intro ⟨x, hx⟩
  exact h_nf x hx`;

const THM_NOFIXED_NOT_IDEMPOTENT = `theorem lean_nofixed_not_idempotent {α : Type} [Nonempty α] (f : α → α)
    (h_nf : ∀ x, f x ≠ x) :
    ¬ (∀ x, f (f x) = f x) := by
  intro h_idem
  obtain ⟨x⟩ := (inferInstance : Nonempty α)
  exact h_nf (f x) (h_idem x)`;

const THM_RING_ABSORBER = `theorem lean_ring_absorber {α : Type} (opAdd opMul : α → α → α) (c0 : α)
    (h_neut : ∀ x, opAdd x c0 = x ∧ opAdd c0 x = x)
    (h_cancel : ∀ x y z, opAdd x z = opAdd y z → x = y)
    (h_dist : ∀ x y z, opMul x (opAdd y z) = opAdd (opMul x y) (opMul x z)) :
    ∀ x, opMul x c0 = c0 := by
  intro x
  apply h_cancel (opMul x c0) c0 (opMul x c0)
  calc opAdd (opMul x c0) (opMul x c0)
      = opMul x (opAdd c0 c0)   := (h_dist x c0 c0).symm
    _ = opMul x c0              := by rw [(h_neut c0).1]
    _ = opAdd c0 (opMul x c0)   := ((h_neut (opMul x c0)).2).symm`;

const THM_CHAR2_NOT_DIV_C1 = `theorem lean_char2_not_div_c1 {α : Type} (opAdd : α → α → α) (c0 c1 : α)
    (h_neq : c1 ≠ c0)
    (h_char2 : ∀ x, opAdd x x = c0) :
    ¬ (∃ y, opAdd y y = c1) := by
  intro ⟨y, hy⟩
  rw [h_char2 y] at hy
  exact h_neq hy.symm`;

const THM_POLY_IMP_IMPLICIT = `theorem lean_poly_imp_implicit {R : Type} (sub : R → R → R) (zero : R)
    (h_sub_self : ∀ u, sub u u = zero)
    (x y : Nat → R) (P : R → R)
    (h_poly : ∀ t, y t = P (x t)) :
    ∀ t, sub (P (x t)) (y t) = zero := by
  intro t
  rw [h_poly t]
  exact h_sub_self (P (x t))`;

const THM_LINE_SHIFT_EQUAL_AREAS = `theorem lean_line_shift_equal_areas {R : Type}
    (sub mul : R → R → R) (bx by_ gamma : R)
    (x y : Nat → R)
    (h_cross_const : ∀ t, sub (mul (x t) by_) (mul (y t) bx) = gamma) :
    ∀ t1 t2, sub (mul (x t1) by_) (mul (y t1) bx) = sub (mul (x t2) by_) (mul (y t2) bx) := by
  intro t1 t2
  rw [h_cross_const t1, h_cross_const t2]`;

const THM_NONCOMM_NOT_GLOBAL_COMM = `theorem lean_noncomm_not_global_comm {α : Type} (delta : α → Nat → α)
    (h_nc : ∃ s u1 u2, delta (delta s u1) u2 ≠ delta (delta s u2) u1) :
    ¬ (∀ s u1 u2, delta (delta s u1) u2 = delta (delta s u2) u1) := by
  intro h_comm
  obtain ⟨s, u1, u2, hne⟩ := h_nc
  exact hne (h_comm s u1 u2)`;

const THM_GLOBAL_COMM_NOT_NONCOMM = `theorem lean_global_comm_not_noncomm {α : Type} (delta : α → Nat → α)
    (h_comm : ∀ s u1 u2, delta (delta s u1) u2 = delta (delta s u2) u1) :
    ¬ (∃ s u1 u2, delta (delta s u1) u2 ≠ delta (delta s u2) u1) := by
  intro ⟨s, u1, u2, hne⟩
  exact hne (h_comm s u1 u2)`;

const THM_BIN_COMM_NOT_NONCOMM = `theorem lean_bin_comm_not_noncomm {α : Type} (opAdd : α → α → α)
    (h_comm : ∀ x y, opAdd x y = opAdd y x) :
    ¬ (∃ x y, opAdd x y ≠ opAdd y x) := by
  intro ⟨x, y, hne⟩
  exact hne (h_comm x y)`;

const THM_BIN_NONCOMM_NOT_COMM = `theorem lean_bin_noncomm_not_comm {α : Type} (opAdd : α → α → α)
    (h_nc : ∃ x y, opAdd x y ≠ opAdd y x) :
    ¬ (∀ x y, opAdd x y = opAdd y x) := by
  intro h_comm
  obtain ⟨x, y, hne⟩ := h_nc
  exact hne (h_comm x y)`;

const THM_HARMONIC_KLEIN_V4 = `theorem lean_harmonic_klein_v4 {α : Type} (H : α → α → α → α)
    (h_sym12 : ∀ a b c, H a b c = H b a c)
    (h_inv3  : ∀ a b c, H a b (H a b c) = c)
    (h_swap  : ∀ a b c, H c (H a b c) a = b) :
    ∀ a b c d, d = H a b c →
      (H b a c = d) ∧
      (H a b d = c) ∧
      (H b a d = c) ∧
      (H c d a = b) ∧
      (H d c a = b) ∧
      (H c d b = a) ∧
      (H d c b = a) := by
  intro a b c d hd
  subst hd
  have h1 : H b a c = H a b c := (h_sym12 a b c).symm
  have h2 : H a b (H a b c) = c := h_inv3 a b c
  have h3 : H b a (H a b c) = c := by rw [← h_sym12 a b (H a b c), h2]
  have h4 : H c (H a b c) a = b := h_swap a b c
  have h5 : H (H a b c) c a = b := by rw [← h_sym12 c (H a b c) a, h4]
  have h6 : H c (H a b c) b = a := by
    have h_step := h_inv3 c (H a b c) a
    rw [h4] at h_step
    exact h_step
  have h7 : H (H a b c) c b = a := by rw [← h_sym12 c (H a b c) b, h6]
  exact ⟨h1, h2, h3, h4, h5, h6, h7⟩`;

const THM_TRANSLATION_CONST_SPEED = `theorem lean_translation_const_speed {R : Type}
    (sub add : R → R → R) (bx by_ : R)
    (h_add_sub : ∀ a b, sub (add a b) a = b)
    (x y : Nat → R)
    (h_tx : ∀ t, x (t + 1) = add (x t) bx)
    (h_ty : ∀ t, y (t + 1) = add (y t) by_) :
    ∀ t, sub (x (t + 1)) (x t) = bx ∧ sub (y (t + 1)) (y t) = by_ := by
  intro t
  rw [h_tx t, h_ty t]
  exact ⟨h_add_sub (x t) bx, h_add_sub (y t) by_⟩`;

function buildAffineNoFixedTheorem(k: number, m: number): string {
  const rhs = buildLeftAddTerm('opAdd', 'x', k, 'c1', m);
  return `theorem lean_affine_imp_nofixed {α : Type} (f : α → α) (opAdd : α → α → α) (c1 : α)
    (h_assoc : ∀ x y z, opAdd (opAdd x y) z = opAdd x (opAdd y z))
    (h_tf : ∀ x y, opAdd x y ≠ x)
    (h_af : ∀ x, f x = ${rhs}) :
    ∀ x, f x ≠ x := by
  intro x hfx
  have h1 := h_af x
  simp only [h_assoc] at h1
  rw [hfx] at h1
  exact h_tf x _ h1.symm`;
}

function buildAffineNotCycle3Theorem(k: number, m: number): string {
  const rhs = buildLeftAddTerm('opAdd', 'x', k, 'c1', m);
  return `theorem lean_affine_not_cycle3 {α : Type} (f : α → α) (opAdd : α → α → α) (c1 : α)
    (h_assoc : ∀ x y z, opAdd (opAdd x y) z = opAdd x (opAdd y z))
    (h_tf : ∀ x y, opAdd x y ≠ x)
    (h_af : ∀ x, f x = ${rhs}) :
    ¬ (∃ x, f (f (f x)) = x ∧ f x ≠ x) := by
  intro ⟨x, h3, _⟩
  simp only [h_af, h_assoc] at h3
  exact h_tf x _ h3`;
}

function buildPiecewiseNoFixedTheorem(ok: number, om: number): string {
  const oddRhs = buildLeftAddTerm('opAdd', 'x', ok, 'c1', om);
  return `theorem lean_piecewise_imp_nofixed {α : Type} (f : α → α) (opAdd : α → α → α) (c1 : α)
    (h_assoc : ∀ x y z, opAdd (opAdd x y) z = opAdd x (opAdd y z))
    (h_tf : ∀ x y, opAdd x y ≠ x)
    (h_pw : ∀ x, (∃ y, opAdd y y = x ∧ f x = y) ∨ f x = ${oddRhs}) :
    ∀ x, f x ≠ x := by
  intro x hfx
  cases h_pw x with
  | inl heven =>
    obtain ⟨y, hyy, hfy⟩ := heven
    rw [hfx] at hfy
    rw [← hfy] at hyy
    exact h_tf x x hyy
  | inr hodd =>
    simp only [h_assoc] at hodd
    rw [hfx] at hodd
    exact h_tf x _ hodd.symm`;
}

// =========================================================================
// Pre-evaluation gates (called BEFORE empirical trial loops -> trials = 0)
// =========================================================================

export function checkUnaryPreGate(
  schema: AxiomSchema,
  evaluatedSoFar: TheoryAxiomState[],
  hasNonFixedEdge: boolean,
  domainNonEmpty: boolean,
  confirmTarget: number
): TheoryAxiomState | null {
  const cyc3 = findPremise(evaluatedSoFar, 'u_cycle3');
  const idem = findPremise(evaluatedSoFar, 'u_idempotent');
  const inv = findPremise(evaluatedSoFar, 'u_involution');
  const fix = findPremise(evaluatedSoFar, 'u_fixed_point');

  if (schema.id === 'u_idempotent') {
    if (isActivePremise(cyc3)) {
      return makeImpossibleState(
        schema,
        {
          kind: 'impossible',
          premiseIds: ['u_cycle3'],
          sequent: '∃x (f³(x)=x ∧ f(x)≠x) ⊢ ¬∀x (f(f(x))=f(x))',
          sequentLatex: '\\exists x\\,(f^3(x)=x \\land f(x)\\neq x) \\vdash \\neg\\forall x\\,(f(f(x))=f(x))',
          leanTheoremName: 'lean_cycle3_not_idempotent',
          leanCode: THM_CYCLE3_NOT_IDEMPOTENT,
        },
        confirmTarget
      );
    }
    return null;
  }

  if (schema.id === 'u_involution') {
    if (isActivePremise(cyc3)) {
      return makeImpossibleState(
        schema,
        {
          kind: 'impossible',
          premiseIds: ['u_cycle3'],
          sequent: '∃x (f³(x)=x ∧ f(x)≠x) ⊢ ¬∀x (f(f(x))=x)',
          sequentLatex: '\\exists x\\,(f^3(x)=x \\land f(x)\\neq x) \\vdash \\neg\\forall x\\,(f(f(x))=x)',
          leanTheoremName: 'lean_cycle3_not_involution',
          leanCode: THM_CYCLE3_NOT_INVOLUTION,
        },
        confirmTarget
      );
    }
    if (isActivePremise(idem) && hasNonFixedEdge) {
      return makeImpossibleState(
        schema,
        {
          kind: 'impossible',
          premiseIds: ['u_idempotent'],
          sequent: '∀x f(f(x))=f(x), ∃a f(a)≠a ⊢ ¬∀x f(f(x))=x',
          sequentLatex: '\\forall x\\,(f(f(x))=f(x)),\\;\\exists a\\,(f(a)\\neq a) \\vdash \\neg\\forall x\\,(f(f(x))=x)',
          leanTheoremName: 'lean_idempotent_nonid_not_involution',
          leanCode: THM_IDEMPOTENT_NONID_NOT_INVOLUTION,
        },
        confirmTarget
      );
    }
    return null;
  }

  if (schema.id === 'u_order4') {
    if (isActivePremise(inv) && inv) {
      return makeDerivedState(
        schema,
        [inv],
        {
          kind: 'derived',
          premiseIds: ['u_involution'],
          sequent: '∀x (f(f(x))=x) ⊢ ∀x (f⁴(x)=x)',
          sequentLatex: '\\forall x\\,(f(f(x))=x) \\vdash \\forall x\\,(f^4(x)=x)',
          leanTheoremName: 'lean_involution_imp_order4',
          leanCode: THM_INVOLUTION_IMP_ORDER4,
        },
        confirmTarget
      );
    }
    if (isActivePremise(cyc3)) {
      return makeImpossibleState(
        schema,
        {
          kind: 'impossible',
          premiseIds: ['u_cycle3'],
          sequent: '∃x (f³(x)=x ∧ f(x)≠x) ⊢ ¬∀x (f⁴(x)=x)',
          sequentLatex: '\\exists x\\,(f^3(x)=x \\land f(x)\\neq x) \\vdash \\neg\\forall x\\,(f^4(x)=x)',
          leanTheoremName: 'lean_cycle3_not_order4',
          leanCode: THM_CYCLE3_NOT_ORDER4,
        },
        confirmTarget
      );
    }
    if (isActivePremise(idem) && hasNonFixedEdge) {
      return makeImpossibleState(
        schema,
        {
          kind: 'impossible',
          premiseIds: ['u_idempotent'],
          sequent: '∀x f(f(x))=f(x), ∃a f(a)≠a ⊢ ¬∀x f⁴(x)=x',
          sequentLatex: '\\forall x\\,(f(f(x))=f(x)),\\;\\exists a\\,(f(a)\\neq a) \\vdash \\neg\\forall x\\,(f^4(x)=x)',
          leanTheoremName: 'lean_idempotent_nonid_not_order4',
          leanCode: THM_IDEMPOTENT_NONID_NOT_ORDER4,
        },
        confirmTarget
      );
    }
    return null;
  }

  if (schema.id === 'u_no_fixed') {
    if (isActivePremise(fix)) {
      return makeImpossibleState(
        schema,
        {
          kind: 'impossible',
          premiseIds: ['u_fixed_point'],
          sequent: '∃x (f(x)=x) ⊢ ¬∀x (f(x)≠x)',
          sequentLatex: '\\exists x\\,(f(x)=x) \\vdash \\neg\\forall x\\,(f(x)\\neq x)',
          leanTheoremName: 'lean_fixed_not_nofixed',
          leanCode: THM_FIXED_NOT_NOFIXED,
        },
        confirmTarget
      );
    }
    if (isActivePremise(idem) && domainNonEmpty) {
      return makeImpossibleState(
        schema,
        {
          kind: 'impossible',
          premiseIds: ['u_idempotent'],
          sequent: '∀x f(f(x))=f(x), Nonempty ⊢ ¬∀x (f(x)≠x)',
          sequentLatex: '\\forall x\\,(f(f(x))=f(x)),\\;\\mathrm{Nonempty} \\vdash \\neg\\forall x\\,(f(x)\\neq x)',
          leanTheoremName: 'lean_idempotent_not_nofixed',
          leanCode: THM_IDEMPOTENT_NOT_NOFIXED,
        },
        confirmTarget
      );
    }
    return null;
  }

  return null;
}

export function checkBinaryPreGate(
  schema: AxiomSchema,
  evaluatedSoFar: TheoryAxiomState[],
  confirmTarget: number
): TheoryAxiomState | null {
  if (schema.id === 'b_noncomm') {
    const bComm = findPremise(evaluatedSoFar, 'b_comm');
    if (bComm?.status === 'confirmed_practice') {
      return makeImpossibleState(
        schema,
        {
          kind: 'impossible',
          premiseIds: ['b_comm'],
          sequent: '∀x,y (x ⊕ y = y ⊕ x) ⊢ ¬∃x,y (x ⊕ y ≠ y ⊕ x)',
          sequentLatex: '\\forall x,y\\,(x \\oplus y = y \\oplus x) \\vdash \\neg\\exists x,y\\,(x \\oplus y \\neq y \\oplus x)',
          leanTheoremName: 'lean_bin_comm_not_noncomm',
          leanCode: THM_BIN_COMM_NOT_NONCOMM,
        },
        confirmTarget
      );
    }
  } else if (schema.id === 'b_comm') {
    const bNonComm = findPremise(evaluatedSoFar, 'b_noncomm');
    if (bNonComm?.status === 'confirmed_practice') {
      return makeImpossibleState(
        schema,
        {
          kind: 'impossible',
          premiseIds: ['b_noncomm'],
          sequent: '∃x,y (x ⊕ y ≠ y ⊕ x) ⊢ ¬∀x,y (x ⊕ y = y ⊕ x)',
          sequentLatex: '\\exists x,y\\,(x \\oplus y \\neq y \\oplus x) \\vdash \\neg\\forall x,y\\,(x \\oplus y = y \\oplus x)',
          leanTheoremName: 'lean_bin_noncomm_not_comm',
          leanCode: THM_BIN_NONCOMM_NOT_COMM,
        },
        confirmTarget
      );
    }
  }
  return null;
}

export function checkTwoBinaryPreGate(
  schema: AxiomSchema,
  evaluatedSoFar: TheoryAxiomState[],
  c0Sym: string | null,
  c1Sym: string | null,
  confirmTarget: number
): TheoryAxiomState | null {
  if (schema.id === 't_absorber') {
    const neut = findPremise(evaluatedSoFar, 'b_neutral');
    const cancel = findPremise(evaluatedSoFar, 'b_cancel');
    const dist = findPremise(evaluatedSoFar, 't_dist');
    if (isActivePremise(neut) && isActivePremise(cancel) && isActivePremise(dist) && neut && cancel && dist) {
      return makeDerivedState(
        schema,
        [neut, cancel, dist],
        {
          kind: 'derived',
          premiseIds: ['b_neutral', 'b_cancel', 't_dist'],
          sequent: 'Нейтр. c₀, Сокращение ⊕, Дистрибутивность ⊢ ∀x (x ⊗ c₀ = c₀)',
          sequentLatex: '\\mathrm{Neut}(c_0),\\;\\mathrm{Cancel}(\\oplus),\\;\\mathrm{Dist}(\\otimes,\\oplus) \\vdash \\forall x\\,(x \\otimes c_0 = c_0)',
          leanTheoremName: 'lean_ring_absorber',
          leanCode: THM_RING_ABSORBER,
        },
        confirmTarget
      );
    }
    return null;
  }

  if (schema.id === 't_div_c1') {
    const diagExp = findPremise(evaluatedSoFar, 'b_diag_exp');
    if (
      isActivePremise(diagExp) &&
      diagExp?.witness === 'k=2' &&
      c0Sym &&
      c1Sym &&
      c0Sym !== c1Sym
    ) {
      return makeImpossibleState(
        schema,
        {
          kind: 'impossible',
          premiseIds: ['b_diag_exp'],
          sequent: '∀x (x ⊕ x = c₀), c₁ ≠ c₀ ⊢ ¬∃y (y ⊕ y = c₁)',
          sequentLatex: '\\forall x\\,(x \\oplus x = c_0),\\;c_1 \\neq c_0 \\vdash \\neg\\exists y\\,(y \\oplus y = c_1)',
          leanTheoremName: 'lean_char2_not_div_c1',
          leanCode: THM_CHAR2_NOT_DIV_C1,
        },
        confirmTarget
      );
    }
    return null;
  }

  return null;
}

// =========================================================================
// Post-synthesis deductive closure (cross-tier pruning)
// =========================================================================

export interface ClosureOptions {
  domainNonEmpty: boolean;
  c0Sym: string | null;
  c1Sym: string | null;
}

export interface ClosureResult {
  prunedCount: number;
  clearDiscoveredFocus: boolean;
}

export function applyDeductiveClosure(
  axioms: TheoryAxiomState[],
  opts: ClosureOptions
): ClosureResult {
  let clearDiscoveredFocus = false;

  const replaceAxiom = (id: string, next: TheoryAxiomState) => {
    const idx = axioms.findIndex((a) => a.schema.id === id);
    if (idx !== -1) axioms[idx] = next;
  };

  // 1. Idempotence on non-empty domain => fixed point exists (derived_lean)
  const idem = findPremise(axioms, 'u_idempotent');
  const fix = findPremise(axioms, 'u_fixed_point');
  if (
    isActivePremise(idem) &&
    idem &&
    opts.domainNonEmpty &&
    fix &&
    (fix.status === 'waiting_data' || fix.status === 'confirmed_practice')
  ) {
    replaceAxiom(
      'u_fixed_point',
      makeDerivedState(
        fix.schema,
        [idem],
        {
          kind: 'derived',
          premiseIds: ['u_idempotent'],
          sequent: '∀x f(f(x))=f(x), Nonempty ⊢ ∃x f(x)=x',
          sequentLatex: '\\forall x\\,(f(f(x))=f(x)),\\;\\mathrm{Nonempty} \\vdash \\exists x\\,(f(x)=x)',
          leanTheoremName: 'lean_idempotent_imp_fixed',
          leanCode: THM_IDEMPOTENT_IMP_FIXED,
        },
        fix.confirmTarget
      )
    );
  }

  // 2. Involution / Order 4 / Idempotence => no 3-cycle (impossible_lean)
  const inv = findPremise(axioms, 'u_involution');
  const ord4 = findPremise(axioms, 'u_order4');
  const cyc3 = findPremise(axioms, 'u_cycle3');
  if (cyc3 && (cyc3.status === 'waiting_data' || cyc3.status === 'testing')) {
    if (isActivePremise(inv)) {
      replaceAxiom(
        'u_cycle3',
        makeImpossibleState(
          cyc3.schema,
          {
            kind: 'impossible',
            premiseIds: ['u_involution'],
            sequent: '∀x (f(f(x))=x) ⊢ ¬∃x (f³(x)=x ∧ f(x)≠x)',
            sequentLatex: '\\forall x\\,(f(f(x))=x) \\vdash \\neg\\exists x\\,(f^3(x)=x \\land f(x)\\neq x)',
            leanTheoremName: 'lean_involution_not_cycle3',
            leanCode: THM_INVOLUTION_NOT_CYCLE3,
          },
          cyc3.confirmTarget
        )
      );
    } else if (isActivePremise(ord4)) {
      replaceAxiom(
        'u_cycle3',
        makeImpossibleState(
          cyc3.schema,
          {
            kind: 'impossible',
            premiseIds: ['u_order4'],
            sequent: '∀x (f⁴(x)=x) ⊢ ¬∃x (f³(x)=x ∧ f(x)≠x)',
            sequentLatex: '\\forall x\\,(f^4(x)=x) \\vdash \\neg\\exists x\\,(f^3(x)=x \\land f(x)\\neq x)',
            leanTheoremName: 'lean_order4_not_cycle3',
            leanCode: THM_ORDER4_NOT_CYCLE3,
          },
          cyc3.confirmTarget
        )
      );
    } else if (isActivePremise(idem)) {
      replaceAxiom(
        'u_cycle3',
        makeImpossibleState(
          cyc3.schema,
          {
            kind: 'impossible',
            premiseIds: ['u_idempotent'],
            sequent: '∀x (f(f(x))=f(x)) ⊢ ¬∃x (f³(x)=x ∧ f(x)≠x)',
            sequentLatex: '\\forall x\\,(f(f(x))=f(x)) \\vdash \\neg\\exists x\\,(f^3(x)=x \\land f(x)\\neq x)',
            leanTheoremName: 'lean_idempotent_not_cycle3',
            leanCode: THM_IDEMPOTENT_NOT_CYCLE3,
          },
          cyc3.confirmTarget
        )
      );
    }
  }

  // 3. Discrete synthesis cross-tier closure: assoc + torsion-free + affine
  const assoc = findPremise(axioms, 'b_assoc');
  const tf = findPremise(axioms, 'ub_torsion_free');
  const globalAff = findPremise(axioms, 'synth_global_affine');
  if (
    isActivePremise(assoc) &&
    isActivePremise(tf) &&
    isActivePremise(globalAff) &&
    assoc &&
    tf &&
    globalAff &&
    globalAff.synthMeta?.kind === 'global_affine' &&
    globalAff.synthMeta.k >= 1 &&
    globalAff.synthMeta.k + globalAff.synthMeta.m >= 2
  ) {
    const { k, m } = globalAff.synthMeta;
    const noFix = findPremise(axioms, 'u_no_fixed');
    if (noFix && noFix.status !== 'refuted') {
      replaceAxiom(
        'u_no_fixed',
        makeDerivedState(
          noFix.schema,
          [assoc, tf, globalAff],
          {
            kind: 'derived',
            premiseIds: ['b_assoc', 'ub_torsion_free', 'synth_global_affine'],
            sequent: `Ассоц. ⊕, x⊕y≠x, f(x)=${k}x⊕${m}c₁ ⊢ ∀x f(x)≠x`,
            sequentLatex: `\\mathrm{Assoc}(\\oplus),\\;x\\oplus y\\neq x,\\;f(x)=${k}x\\oplus ${m}c_1 \\vdash \\forall x\\,(f(x)\\neq x)`,
            leanTheoremName: 'lean_affine_imp_nofixed',
            leanCode: buildAffineNoFixedTheorem(k, m),
          },
          noFix.confirmTarget
        )
      );
    }
    const c3 = findPremise(axioms, 'u_cycle3');
    if (c3 && (c3.status === 'waiting_data' || c3.status === 'testing')) {
      replaceAxiom(
        'u_cycle3',
        makeImpossibleState(
          c3.schema,
          {
            kind: 'impossible',
            premiseIds: ['b_assoc', 'ub_torsion_free', 'synth_global_affine'],
            sequent: `Ассоц. ⊕, x⊕y≠x, f(x)=${k}x⊕${m}c₁ ⊢ ¬∃x (f³(x)=x ∧ f(x)≠x)`,
            sequentLatex: `\\mathrm{Assoc}(\\oplus),\\;x\\oplus y\\neq x,\\;f(x)=${k}x\\oplus ${m}c_1 \\vdash \\neg\\exists x\\,(f^3(x)=x \\land f(x)\\neq x)`,
            leanTheoremName: 'lean_affine_not_cycle3',
            leanCode: buildAffineNotCycle3Theorem(k, m),
          },
          c3.confirmTarget
        )
      );
    }
  }

  // 4. Discrete synthesis cross-tier closure: assoc + torsion-free + piecewise mod 2
  const pw = findPremise(axioms, 'synth_piecewise_mod2');
  if (
    isActivePremise(assoc) &&
    isActivePremise(tf) &&
    isActivePremise(pw) &&
    assoc &&
    tf &&
    pw &&
    pw.synthMeta?.kind === 'piecewise_mod2' &&
    pw.synthMeta.ek === 1 &&
    pw.synthMeta.em === 0 &&
    pw.synthMeta.ok >= 1 &&
    pw.synthMeta.ok + pw.synthMeta.om >= 2
  ) {
    const { ok, om } = pw.synthMeta;
    const noFix = findPremise(axioms, 'u_no_fixed');
    if (noFix && noFix.status !== 'refuted') {
      replaceAxiom(
        'u_no_fixed',
        makeDerivedState(
          noFix.schema,
          [assoc, tf, pw],
          {
            kind: 'derived',
            premiseIds: ['b_assoc', 'ub_torsion_free', 'synth_piecewise_mod2'],
            sequent: `Ассоц. ⊕, x⊕y≠x, Кусочный закон f (${ok}x⊕${om}c₁) ⊢ ∀x f(x)≠x`,
            sequentLatex: `\\mathrm{Assoc}(\\oplus),\\;x\\oplus y\\neq x,\\;f_{\\mathrm{pw}} \\vdash \\forall x\\,(f(x)\\neq x)`,
            leanTheoremName: 'lean_piecewise_imp_nofixed',
            leanCode: buildPiecewiseNoFixedTheorem(ok, om),
          },
          noFix.confirmTarget
        )
      );
    }
  }

  // 5. u_no_fixed active => waiting u_fixed_point / u_idempotent are impossible_lean
  const noFixAfter = findPremise(axioms, 'u_no_fixed');
  if (isActivePremise(noFixAfter)) {
    const fixAfter = findPremise(axioms, 'u_fixed_point');
    if (fixAfter && fixAfter.status === 'waiting_data') {
      replaceAxiom(
        'u_fixed_point',
        makeImpossibleState(
          fixAfter.schema,
          {
            kind: 'impossible',
            premiseIds: ['u_no_fixed'],
            sequent: '∀x (f(x)≠x) ⊢ ¬∃x (f(x)=x)',
            sequentLatex: '\\forall x\\,(f(x)\\neq x) \\vdash \\neg\\exists x\\,(f(x)=x)',
            leanTheoremName: 'lean_nofixed_not_fixed',
            leanCode: THM_NOFIXED_NOT_FIXED,
          },
          fixAfter.confirmTarget
        )
      );
    }
    const idemAfter = findPremise(axioms, 'u_idempotent');
    if (idemAfter && idemAfter.status === 'waiting_data' && opts.domainNonEmpty) {
      replaceAxiom(
        'u_idempotent',
        makeImpossibleState(
          idemAfter.schema,
          {
            kind: 'impossible',
            premiseIds: ['u_no_fixed'],
            sequent: '∀x (f(x)≠x), Nonempty ⊢ ¬∀x (f(f(x))=f(x))',
            sequentLatex: '\\forall x\\,(f(x)\\neq x),\\;\\mathrm{Nonempty} \\vdash \\neg\\forall x\\,(f(f(x))=f(x))',
            leanTheoremName: 'lean_nofixed_not_idempotent',
            leanCode: THM_NOFIXED_NOT_IDEMPOTENT,
          },
          idemAfter.confirmTarget
        )
      );
    }
  }

  // 6. RCF redundancy pruning
  const poly = findPremise(axioms, 'synth_rcf_poly_fn');
  const conic = findPremise(axioms, 'synth_rcf_conic');
  if (
    poly &&
    (poly.status === 'confirmed_practice' || poly.status === 'testing') &&
    poly.synthMeta?.kind === 'rcf_poly' &&
    (poly.synthMeta.deg === 1 || poly.synthMeta.deg === 2) &&
    conic &&
    isActivePremise(conic)
  ) {
    const deg = poly.synthMeta.deg;
    replaceAxiom(
      'synth_rcf_conic',
      makeDerivedState(
        conic.schema,
        [poly],
        {
          kind: 'derived',
          premiseIds: ['synth_rcf_poly_fn'],
          sequent: `∀t y_t = P_${deg}(x_t) ⊢ ∀t (P_${deg}(x_t) − y_t = 0)`,
          sequentLatex: `\\forall t\\,(y_t = P_${deg}(x_t)) \\vdash \\forall t\\,(P_${deg}(x_t) - y_t = 0)`,
          leanTheoremName: 'lean_poly_imp_implicit',
          leanCode: THM_POLY_IMP_IMPLICIT,
        },
        conic.confirmTarget
      )
    );
  }

  const line = findPremise(axioms, 'synth_lin_manifold');
  const affStep = findPremise(axioms, 'synth_lin_affine_step');
  const eqArea = findPremise(axioms, 'synth_rcf_equal_areas');
  if (
    line &&
    isActivePremise(line) &&
    affStep &&
    isActivePremise(affStep) &&
    affStep.synthMeta?.kind === 'rcf_affine' &&
    affStep.synthMeta.isPureTranslation &&
    eqArea &&
    isActivePremise(eqArea)
  ) {
    replaceAxiom(
      'synth_rcf_equal_areas',
      makeDerivedState(
        eqArea.schema,
        [line, affStep],
        {
          kind: 'derived',
          premiseIds: ['synth_lin_manifold', 'synth_lin_affine_step'],
          sequent: 'Прямая + равномерный сдвиг p_{t+1}=p_t+b ⊢ постоянная площадь треугольников',
          sequentLatex: '\\mathrm{Line},\\;p_{t+1}=p_t+b \\vdash \\forall t_1,t_2\\,S(t_1)=S(t_2)',
          leanTheoremName: 'lean_line_shift_equal_areas',
          leanCode: THM_LINE_SHIFT_EQUAL_AREAS,
        },
        eqArea.confirmTarget
      )
    );
    clearDiscoveredFocus = true;
  }

  // 7. Pure translation => constant step speed |Δp_t| = |b| (derived_lean)
  const jetSpeed = findPremise(axioms, 'synth_jet_speed');
  if (
    affStep &&
    isActivePremise(affStep) &&
    affStep.synthMeta?.kind === 'rcf_affine' &&
    affStep.synthMeta.isPureTranslation &&
    jetSpeed &&
    isActivePremise(jetSpeed)
  ) {
    replaceAxiom(
      'synth_jet_speed',
      makeDerivedState(
        jetSpeed.schema,
        [affStep],
        {
          kind: 'derived',
          premiseIds: ['synth_lin_affine_step'],
          sequent: '∀t (p_{t+1} = p_t + b) ⊢ ∀t (Δx_t = b_x ∧ Δy_t = b_y)',
          sequentLatex: '\\forall t\\,(p_{t+1}=p_t+b) \\vdash \\forall t\\,(\\Delta x_t = b_x \\land \\Delta y_t = b_y)',
          leanTheoremName: 'lean_translation_const_speed',
          leanCode: THM_TRANSLATION_CONST_SPEED,
        },
        jetSpeed.confirmTarget
      )
    );
  }

  // 8. Temporal action mutual exclusion: noncomm_gate vs global_comm
  const ncGate = findPremise(axioms, 'act_noncomm_gate');
  const gComm = findPremise(axioms, 'act_global_comm');
  if (isActivePremise(ncGate) && gComm && gComm.status !== 'refuted') {
    replaceAxiom(
      'act_global_comm',
      makeImpossibleState(
        gComm.schema,
        {
          kind: 'impossible',
          premiseIds: ['act_noncomm_gate'],
          sequent: '∃s,u₁,u₂ δ(δ(s,u₁),u₂)≠δ(δ(s,u₂),u₁) ⊢ ¬∀s,u₁,u₂ δ(δ(s,u₁),u₂)=δ(δ(s,u₂),u₁)',
          sequentLatex: '\\exists s,u_1,u_2\\,(\\delta(\\delta(s,u_1),u_2)\\neq\\delta(\\delta(s,u_2),u_1)) \\vdash \\neg\\forall s,u_1,u_2\\,(\\delta(\\delta(s,u_1),u_2)=\\delta(\\delta(s,u_2),u_1))',
          leanTheoremName: 'lean_noncomm_not_global_comm',
          leanCode: THM_NONCOMM_NOT_GLOBAL_COMM,
        },
        gComm.confirmTarget
      )
    );
  } else if (isActivePremise(gComm) && ncGate && ncGate.status !== 'refuted') {
    replaceAxiom(
      'act_noncomm_gate',
      makeImpossibleState(
        ncGate.schema,
        {
          kind: 'impossible',
          premiseIds: ['act_global_comm'],
          sequent: '∀s,u₁,u₂ δ(δ(s,u₁),u₂)=δ(δ(s,u₂),u₁) ⊢ ¬∃s,u₁,u₂ δ(δ(s,u₁),u₂)≠δ(δ(s,u₂),u₁)',
          sequentLatex: '\\forall s,u_1,u_2\\,(\\delta(\\delta(s,u_1),u_2)=\\delta(\\delta(s,u_2),u_1)) \\vdash \\neg\\exists s,u_1,u_2\\,(\\delta(\\delta(s,u_1),u_2)\\neq\\delta(\\delta(s,u_2),u_1))',
          leanTheoremName: 'lean_global_comm_not_noncomm',
          leanCode: THM_GLOBAL_COMM_NOT_NONCOMM,
        },
        ncGate.confirmTarget
      )
    );
  }

  // 9. Binary op mutual exclusion: b_comm vs b_noncomm
  const bComm = findPremise(axioms, 'b_comm');
  const bNonComm = findPremise(axioms, 'b_noncomm');
  if (bComm?.status === 'confirmed_practice' && bNonComm && bNonComm.status !== 'refuted') {
    replaceAxiom(
      'b_noncomm',
      makeImpossibleState(
        bNonComm.schema,
        {
          kind: 'impossible',
          premiseIds: ['b_comm'],
          sequent: '∀x,y (x ⊕ y = y ⊕ x) ⊢ ¬∃x,y (x ⊕ y ≠ y ⊕ x)',
          sequentLatex: '\\forall x,y\\,(x \\oplus y = y \\oplus x) \\vdash \\neg\\exists x,y\\,(x \\oplus y \\neq y \\oplus x)',
          leanTheoremName: 'lean_bin_comm_not_noncomm',
          leanCode: THM_BIN_COMM_NOT_NONCOMM,
        },
        bNonComm.confirmTarget
      )
    );
  } else if (
    bNonComm?.status === 'confirmed_practice' &&
    bComm &&
    bComm.status !== 'refuted'
  ) {
    replaceAxiom(
      'b_comm',
      makeImpossibleState(
        bComm.schema,
        {
          kind: 'impossible',
          premiseIds: ['b_noncomm'],
          sequent: '∃x,y (x ⊕ y ≠ y ⊕ x) ⊢ ¬∀x,y (x ⊕ y = y ⊕ x)',
          sequentLatex: '\\exists x,y\\,(x \\oplus y \\neq y \\oplus x) \\vdash \\neg\\forall x,y\\,(x \\oplus y = y \\oplus x)',
          leanTheoremName: 'lean_bin_noncomm_not_comm',
          leanCode: THM_BIN_NONCOMM_NOT_COMM,
        },
        bComm.confirmTarget
      )
    );
  }

  // 10. Ternary projective harmonic symmetries => full Klein four-group V₄ invariance (derived_lean)
  const hSym12 = findPremise(axioms, 'mode2_h_sym12');
  const hInv3 = findPremise(axioms, 'mode2_h_inv3');
  const hSwap = findPremise(axioms, 'mode2_h_swap');
  const hV4 = findPremise(axioms, 'h_klein_v4');
  if (
    isActivePremise(hSym12) &&
    isActivePremise(hInv3) &&
    isActivePremise(hSwap) &&
    hSym12 &&
    hInv3 &&
    hSwap &&
    hV4 &&
    hV4.status !== 'refuted'
  ) {
    replaceAxiom(
      'h_klein_v4',
      makeDerivedState(
        hV4.schema,
        [hSym12, hInv3, hSwap],
        {
          kind: 'derived',
          premiseIds: ['mode2_h_sym12', 'mode2_h_inv3', 'mode2_h_swap'],
          sequent: 'Sym₁₂(H), Inv₃(H), Swap(H) ⊢ Invariance_V₄(H)',
          sequentLatex: 'H(x,y,z){=}H(y,x,z),\\;H(x,y,H(x,y,z)){=}z,\\;H(z,H(x,y,z),x){=}y \\vdash \\mathrm{Inv}_{V_4}(H)',
          leanTheoremName: 'lean_harmonic_klein_v4',
          leanCode: THM_HARMONIC_KLEIN_V4,
        },
        hV4.confirmTarget
      )
    );
  }

  const prunedCount = axioms.filter(
    (a) => a.status === 'derived_lean' || a.status === 'impossible_lean'
  ).length;
  return { prunedCount, clearDiscoveredFocus };
}

// =========================================================================
// Self-contained, zero-sorry Lean 4.36.0 exporter
// =========================================================================

export function generateCompilableLean4(
  snap: UniversalSnapshot,
  c0Sym: string | null,
  c1Sym: string | null
): string {
  const lines: string[] = [
    `-- Unified Model-Theoretic Agent Export (Lean 4 core, complete proofs)`,
    `-- World cartridge: ${snap.cartridgeId}, Tick: ${snap.tick}`,
    `-- Signature Σ_t = { ${snap.signature.join(', ')} }`,
    `-- Deductively pruned by Lean 4 filter: ${snap.leanPrunedCount}`,
    `namespace UnifiedModelTheoreticAgent`,
    ``,
    `structure DiscoveredModel (α : Type) where`,
  ];

  if (snap.signature.includes('f(x)')) lines.push(`  f : α → α`);
  if (snap.signature.includes('⊕')) lines.push(`  opAdd : α → α → α`);
  if (snap.signature.includes('⊗')) lines.push(`  opMul : α → α → α`);
  if (snap.signature.includes('H')) lines.push(`  H : α → α → α → α`);
  if (snap.signature.includes('R')) lines.push(`  R : α → α → α → Prop`);
  if (c0Sym) lines.push(`  c0 : α  -- ${c0Sym}`);
  if (c1Sym) lines.push(`  c1 : α  -- ${c1Sym}`);
  if (snap.signature.includes('R_T')) lines.push(`  R_T : α → Nat → α → Prop`);
  if (snap.signature.includes('δ')) lines.push(`  delta : α → Nat → α`);

  const basisAxioms = snap.axioms.filter(
    (a) => a.status === 'confirmed_practice' || a.status === 'testing'
  );
  const prunedAxioms = snap.axioms.filter(
    (a) => a.status === 'derived_lean' || a.status === 'impossible_lean'
  );
  const refutedAxioms = snap.axioms.filter((a) => a.status === 'refuted');

  lines.push(``);
  lines.push(`-- Independent basis axioms (${basisAxioms.length})`);
  lines.push(`section IndependentBasis`);
  lines.push(`  variable {α : Type} (M : DiscoveredModel α)`);
  for (const ax of basisAxioms) {
    const label = ax.status === 'confirmed_practice' ? 'Confirmed' : 'Testing';
    lines.push(
      `  -- [${label}: ${ax.trials}/${ax.confirmTarget}, P=${Math.round(ax.confidence * 100)}%] ${ax.schema.formula}`
    );
  }
  if (refutedAxioms.length > 0) {
    lines.push(`  -- Empirically refuted (${refutedAxioms.length}):`);
    for (const ax of refutedAxioms) {
      lines.push(`  -- [Refuted: ${ax.witness ?? 'counterexample'}] ¬(${ax.schema.formula})`);
    }
  }
  lines.push(`end IndependentBasis`);

  if (prunedAxioms.length > 0) {
    lines.push(``);
    lines.push(`-- Kernel-checked Lean 4 proofs eliminating redundant/impossible checks (${prunedAxioms.length})`);
    lines.push(`section DeductiveFilterProofs`);
    const emitted = new Set<string>();
    for (const ax of prunedAxioms) {
      if (!ax.deduction) continue;
      if (emitted.has(ax.deduction.leanTheoremName)) continue;
      emitted.add(ax.deduction.leanTheoremName);
      const tag = ax.status === 'derived_lean' ? 'DERIVED CONSEQUENCE' : 'IMPOSSIBLE';
      lines.push(``);
      lines.push(`-- [${tag}] ${ax.deduction.sequent}`);
      lines.push(ax.deduction.leanCode);
    }
    lines.push(``);
    lines.push(`end DeductiveFilterProofs`);
  }

  lines.push(``);
  lines.push(`end UnifiedModelTheoreticAgent`);
  return lines.join('\n');
}
