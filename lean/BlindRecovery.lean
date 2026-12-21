-- Standalone Lean 4.36.0 formalization (zero imports, complete proofs)
-- Grounding, projective, and identification statements for the Model-Theoretic Agent preprint:
--   Proposition: sensory grounding of negation, noise reduct, and equal-slot arity
--   Proposition: projective harmonic fourth-point operator and Klein four-group V₄
--   Proposition: identification by rejection, predicate splitting, and complete table check

namespace BlindRecoveryAndProjectiveLean

-- ============================================================================
-- PART I: Sensory grounding of negation, noise reduct, and arity
-- ============================================================================

/-- 1. Recovery of negation from positive functional observations:
    Without any Tarski truth/falsity flag from the external world, functionality
    of a channel `R` turns a single positive observation `R x b` into all
    negative atoms `¬ R x b'` for `b' ≠ b`. -/
theorem functional_positive_recovers_negation {X Y : Type} (R : X → Y → Prop)
    (h_func : ∀ x y₁ y₂, R x y₁ → R x y₂ → y₁ = y₂)
    (x : X) (b b' : Y) (h_pos : R x b) (h_neq : b' ≠ b) :
    ¬ R x b' := by
  intro h_other
  exact h_neq (h_func x b' b h_other h_pos)

/-- 2. Exact characterization of the blind context-flip noise reduct on bit
    frames `Ω → Fin D → Bool`: a coordinate `j` flips inside some clean context
    iff it does not belong to the clean coordinate set `clean`. -/
def IsDeterminedByClean {Ω : Type} {D : Nat} (clean : Nat → Bool)
    (w : Ω → Fin D → Bool) (j : Fin D) : Prop :=
  ∀ ω₁ ω₂ : Ω, (∀ i : Fin D, clean i.val = true → w ω₁ i = w ω₂ i) → w ω₁ j = w ω₂ j

def FlipsInCleanContext {Ω : Type} {D : Nat} (clean : Nat → Bool)
    (w : Ω → Fin D → Bool) (j : Fin D) : Prop :=
  ∃ ω₁ ω₂ : Ω, (∀ i : Fin D, clean i.val = true → w ω₁ i = w ω₂ i) ∧ w ω₁ j ≠ w ω₂ j

theorem noise_reduct_characterization {Ω : Type} {D : Nat}
    (clean : Nat → Bool) (w : Ω → Fin D → Bool)
    (h_signal : ∀ j : Fin D, clean j.val = true → IsDeterminedByClean clean w j)
    (h_noise_flips : ∀ j : Fin D, clean j.val = false → FlipsInCleanContext clean w j) :
    ∀ j : Fin D, FlipsInCleanContext clean w j ↔ clean j.val = false := by
  intro j
  cases hc : clean j.val with
  | false =>
    exact ⟨fun _ => rfl, fun _ => h_noise_flips j hc⟩
  | true =>
    constructor
    · intro ⟨ω₁, ω₂, h_ctx, h_neq⟩
      exact False.elim (h_neq (h_signal j hc ω₁ ω₂ h_ctx))
    · intro h_false
      cases h_false

/-- 3. Unique minimal collision-free input boundary:
    `PrefixFunctional Sample p` states that the first `p` bits of every frame
    in `Sample` uniquely determine all remaining bits at indices `≥ p`. -/
def AgreeOnPrefix {N : Nat} (p : Nat) (u v : Fin N → Bool) : Prop :=
  ∀ i : Fin N, i.val < p → u i = v i

def AgreeOnSuffix {N : Nat} (p : Nat) (u v : Fin N → Bool) : Prop :=
  ∀ i : Fin N, p ≤ i.val → u i = v i

def PrefixFunctional {N : Nat} (Sample : (Fin N → Bool) → Prop) (p : Nat) : Prop :=
  ∀ u v : Fin N → Bool, Sample u → Sample v → AgreeOnPrefix p u v → AgreeOnSuffix p u v

theorem unique_minimal_collision_free_boundary {N : Nat}
    (Sample : (Fin N → Bool) → Prop)
    (p_true : Nat)
    (h_det : PrefixFunctional Sample p_true)
    (h_ess : ∀ p' : Nat, p' < p_true →
      ∃ u v : Fin N → Bool,
        Sample u ∧ Sample v ∧
        AgreeOnPrefix p' u v ∧
        ∃ q : Fin N, p_true ≤ q.val ∧ u q ≠ v q) :
    PrefixFunctional Sample p_true ∧
    (∀ p' : Nat, p' < p_true → ¬ PrefixFunctional Sample p') ∧
    (∀ p'' : Nat, p_true ≤ p'' → PrefixFunctional Sample p'') := by
  refine ⟨h_det, ?_, ?_⟩
  · intro p' hp' h_func
    obtain ⟨u, v, hu, hv, h_pre, q, hq_ge, hq_ne⟩ := h_ess p' hp'
    have h_suf := h_func u v hu hv h_pre
    exact hq_ne (h_suf q (Nat.le_trans (Nat.le_of_lt hp') hq_ge))
  · intro p'' hp'' u v hu hv h_pre2
    have h_pre1 : AgreeOnPrefix p_true u v :=
      fun i hi => h_pre2 i (Nat.lt_of_lt_of_le hi hp'')
    have h_suf1 := h_det u v hu hv h_pre1
    exact fun i hi => h_suf1 i (Nat.le_trans hp'' hi)

/-- 4. Unique equal-slot arity recovery:
    For clean frames of total width `N = (k + 1) * L` and minimal collision-free
    input boundary `p = k * L` (with `L > 0`), both the slot width `L = N - p`
    and the arity `k` are uniquely determined. -/
theorem unique_equal_slot_arity (k₁ L₁ k₂ L₂ : Nat)
    (hL₁ : 0 < L₁)
    (h_total : (k₁ + 1) * L₁ = (k₂ + 1) * L₂)
    (h_prefix : k₁ * L₁ = k₂ * L₂) :
    L₁ = L₂ ∧ k₁ = k₂ := by
  have h1 : (k₁ + 1) * L₁ = k₁ * L₁ + L₁ := Nat.succ_mul k₁ L₁
  have h2 : (k₂ + 1) * L₂ = k₂ * L₂ + L₂ := Nat.succ_mul k₂ L₂
  rw [h1, h2, h_prefix] at h_total
  have hL : L₁ = L₂ := Nat.add_left_cancel h_total
  subst hL
  have hk : k₁ = k₂ := Nat.eq_of_mul_eq_mul_right hL₁ h_prefix
  exact ⟨rfl, hk⟩

-- ============================================================================
-- PART II: Proposition 3.5 — Harmonic Quadruple & Klein Four-Group V₄
-- ============================================================================

/-- From the three equational laws of a ternary harmonic fourth-point operator
    `H(a, b, c) = d` (characterizing cross-ratio `(a, b; c, d) = -1` on distinct
    points of `ℂℙ¹`), the seven nontrivial presentations of the harmonic
    quadruple follow purely equationally. A general cross-ratio is invariant
    under the Klein four-group V₄; the extra swaps inside each pair appear
    because λ = −1 is fixed by λ ↦ 1/λ, and together they form a Sylow
    2-subgroup of S₄ isomorphic to D₄. -/
theorem lean_harmonic_klein_v4 {P : Type} (H : P → P → P → P)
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
  exact ⟨h1, h2, h3, h4, h5, h6, h7⟩

-- ============================================================================
-- PART III: Identification by rejection, predicate splitting, and table check
-- ============================================================================

/-- A single counterexample refutes a universally quantified law. -/
theorem counterexample_refutes_universal {α : Type} (θ : α → Prop) (a : α)
    (h : ¬ θ a) : ¬ ∀ x, θ x :=
  fun hall => h (hall a)

/-- Positive instances on a sample do not certify a universal law: if some
    element outside the sample falsifies `θ`, the law remains false. -/
theorem positive_sample_does_not_certify_universal {α : Type}
    (θ sample : α → Prop)
    (h_pos : ∀ x, sample x → θ x)
    (h_miss : ∃ a, ¬ θ a) :
    (∀ x, sample x → θ x) ∧ ¬ ∀ x, θ x :=
  ⟨h_pos, fun hall =>
    match h_miss with
    | ⟨a, ha⟩ => ha (hall a)⟩

/-- A learner that keeps a hypothesis after every counterexample retains a
    false universal law. -/
theorem no_retraction_keeps_false_universal {α : Type} (θ : α → Prop)
    (accepted : Prop) (a : α)
    (h_acc : accepted) (h_bad : ¬ θ a)
    (h_keep : accepted → ¬ θ a → accepted) :
    accepted ∧ ¬ ∀ x, θ x :=
  ⟨h_keep h_acc h_bad, counterexample_refutes_universal θ a h_bad⟩

/-- Mixed sum-or-product predicate on `Int`. -/
def MixedR (x y z : Int) : Prop := x + y = z ∨ x * y = z

theorem mixed_R_not_functional :
    ¬ ∀ x y z1 z2 : Int, MixedR x y z1 → MixedR x y z2 → z1 = z2 := by
  intro h
  have h1 : MixedR 2 3 5 := Or.inl rfl
  have h2 : MixedR 2 3 6 := Or.inr rfl
  have heq : (5 : Int) = 6 := h 2 3 5 6 h1 h2
  cases heq

def IsGraphOf (R : Int → Int → Int → Prop) (op : Int → Int → Int) : Prop :=
  ∀ x y z, R x y z ↔ op x y = z

theorem graph_of_operation_functional (R : Int → Int → Int → Prop)
    (op : Int → Int → Int) (h : IsGraphOf R op) :
    ∀ x y z1 z2, R x y z1 → R x y z2 → z1 = z2 := by
  intro x y z1 z2 h1 h2
  have e1 : op x y = z1 := (h x y z1).mp h1
  have e2 : op x y = z2 := (h x y z2).mp h2
  exact e1.symm.trans e2

/-- The mixed predicate is not the graph of any binary operation, hence cannot
    be packed as a functional ring channel in the unsplit signature `{R}`. -/
theorem mixed_R_not_graph_of_any_operation :
    ¬ ∃ op : Int → Int → Int, IsGraphOf MixedR op := by
  intro hex
  match hex with
  | ⟨op, h⟩ =>
    exact mixed_R_not_functional (graph_of_operation_functional MixedR op h)

theorem mixed_R_is_not_addition_graph :
    ¬ IsGraphOf MixedR (fun x y => x + y) := by
  intro h
  have hR : MixedR 2 3 6 := Or.inr rfl
  have hsum : (2 : Int) + 3 = 6 := (h 2 3 6).mp hR
  omega

theorem mixed_R_is_not_multiplication_graph :
    ¬ IsGraphOf MixedR (fun x y => x * y) := by
  intro h
  have hR : MixedR 2 3 5 := Or.inl rfl
  have hprod : (2 : Int) * 3 = 5 := (h 2 3 5).mp hR
  omega

/-- The unit is not halved in `Int`. -/
theorem int_unit_not_halvable : ¬ ∃ y : Int, y + y = 1 := by
  intro hy
  match hy with
  | ⟨y, h⟩ =>
    omega

/-- The unit is halved in `Rat`. -/
theorem rat_unit_halvable : ∃ y : Rat, y + y = 1 :=
  ⟨(1 : Rat) / 2, by native_decide⟩

/-- One existential query separates the two rings. -/
theorem z_q_separated_by_halving_unit :
    (¬ ∃ y : Int, y + y = 1) ∧ (∃ y : Rat, y + y = 1) :=
  ⟨int_unit_not_halvable, rat_unit_halvable⟩

def AllTrue {N : Nat} (P : Fin N → Bool) : Prop :=
  ∀ i : Fin N, P i = true

/-- If a universal table law is false, a complete scan finds a counterexample. -/
theorem exhaustive_check_finds_counterexample {N : Nat} (P : Fin N → Bool)
    (h : ¬ AllTrue P) : ∃ i : Fin N, P i = false := by
  apply Classical.byContradiction
  intro hnone
  apply h
  intro i
  cases hp : P i with
  | true => rfl
  | false =>
    exact False.elim (hnone ⟨i, hp⟩)

/-- A partial scan that sees only positive cells cannot certify a universal
    table law: an uninspected cell may still be a counterexample. -/
theorem partial_check_cannot_certify {N : Nat}
    (seen : Fin N → Bool) (h_partial : ∃ j : Fin N, seen j = false) :
    ∃ P : Fin N → Bool,
      (∀ i : Fin N, seen i = true → P i = true) ∧ ¬ AllTrue P := by
  obtain ⟨j, hj⟩ := h_partial
  refine ⟨fun i => if i = j then false else true, ?_, ?_⟩
  · intro i hi
    have hne : i ≠ j := by
      intro eq
      subst eq
      cases hj.symm.trans hi
    simp [hne]
  · intro hall
    have hcell : (if j = j then false else true) = true := hall j
    simp at hcell

end BlindRecoveryAndProjectiveLean
