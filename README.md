# Model-Theoretic Agent — Interactive Lab

An interactive demo of a checking loop for unknown worlds: blind frame layout (`inferLayout` + noise-bit reduct), **Mode I** checks against a short schema bank, **Mode II** splits a mixed channel or searches very short identities, and a finite **Lean 4** filter stores a few textbook facts (zero `sorry`). This is a prototype report, not a research claim.

## Features

- **Unified blind discovery engine** (`UniversalAgent`) with zero hardcoded world names or coordinate side-channels.
- **Kernel-checked textbook facts** (`lean/BlindRecovery.lean`, Lean 4.36.0, zero imports, zero `sorry`):
  - Recovery of negation from positive functional observations (`functional_positive_recovers_negation`).
  - Context-flip noise reduct characterization (`noise_reduct_characterization`).
  - Unique minimal collision-free input boundary and equal-slot arity recovery (`unique_minimal_collision_free_boundary`, `unique_equal_slot_arity`).
  - Full Klein four-group `V₄` invariance derived equationally from 3 harmonic identities (`lean_harmonic_klein_v4`).
  - Identification by counterexample rejection, splitting of the mixed predicate `R`, separation of `Z` and `Q`, and complete finite-table check (`counterexample_refutes_universal`, `mixed_R_not_graph_of_any_operation`, `z_q_separated_by_halving_unit`, `partial_check_cannot_certify`).
- **9 interactive worlds:**
  - `Integers Z / Rationals Q / Mixed ⟨Z; R⟩` — separates `Z` vs `Q` via `∃y (y ⊕ y = c₁)`, and in **Mode II** (`Z_mixed`) splits a single non-functional predicate `R(x,y,z) ⇔ (x+y=z ∨ xy=z)` into definable `⊕_inv` and `⊗_inv`.
  - `Projective ℂℙ¹` — 16-point Gaussian-rational constellation with harmonic cross-ratio `(a,b;c,d) = −1` (`4 × 4 + 1` = 17 bits); drops noise `bit#16`, searches ternary terms of depth `≤ 2` for short laws of `H(a,b,c)` in **Mode II**, and derives Klein `V₄` invariance in Lean 4.
  - `Plane ℝ²` — binary `5×5` CCD frames (input + output = 50 bits).
  - `Telescope 10×10` — passive astronomical CCD (`3×3 = 9`, `5×5 = 25`, `10×10 = 100` px) with direct sub-pixel centroid readout on Star S2 (Sgr A\*), Mars (JPL), Asteroid (1566) Icarus, ballistic parabola, and custom points.
  - `Tetrahedron (A₄)` — 4 labeled vertices (`3 × 8 = 24` bits, lossless), discovers non-abelian group theory.
  - `Loop (8)` — intercalate-perturbed `Z₂³` with 4 changed cells (`2×2` intercalate); refutes `b_assoc` and `b_comm`, then mines short exponent-2 identities in **Mode II**.
  - `Collatz / 3n+1` (`3n+1`, `5n+1`, `2n+1`) — blind term synthesis over `{f, ⊕, c₁}`.
  - `Ring Z/8Z` and `Galois Field F₁₂₅ = F₅³`.
- **Lean 4 deductive filter:** prunes derivable consequences (`T ⊢ φ`) and impossibilities (`T ⊢ ¬φ`) with 0 wasted empirical trials.
- **Post-hoc Classical Theory Encyclopedia** (`RegistryModal`) with deep-links from discovered axioms.

## Local Development

```bash
npm install
npm run dev
```

## Tests & Production Build

```bash
npm test -- --run
npm run build
```

## Deploy to Vercel

Import this repository in Vercel — `vercel.json` is preconfigured for Vite static output (`dist/`).

---

*Интерактивный веб-прототип теоретико-модельного агента: слепое восстановление сигнатуры, редукт шумовых признаков, Режим I (упаковка банком теорий) и Режим II (изобретение предикатов в ⟨Z; R⟩ и коротких тождеств на ℂℙ¹ / V₄ и лупе порядка 8), дедуктивный фильтр Lean 4 без `sorry` и внешний справочник классических теорий.*
