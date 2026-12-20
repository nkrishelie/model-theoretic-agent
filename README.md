# Model-Theoretic Agent — Interactive Lab

An interactive web prototype exploring **model-theoretic AI**: blind signature discovery, lattice navigation (expansion & reversible reduct), `dcl(∅)` constant emergence, continuous RCF / 1-jet / analytic synthesis, discrete term synthesis, and deductive pruning exported to **Lean 4** (zero `sorry`).

## Features

- **Unified blind discovery engine** (`UniversalAgent`) with zero hardcoded world names or coordinate side-channels.
- **9 interactive worlds:**
  - `Room [0,1]²` — pure first-order two-stage `R_T(s,u,s') → δ(s,u)` after blinking noise-bit reduct.
  - `Plane ℝ²` — binary `5×5` CCD frames (input + output = 50 bits) compressed to 10-bit PCA (`central_inversion`, `rotation_90`, `mirror_axis`, `attractor_snap`).
  - `Telescope 10×10` — passive astronomical CCD (`3×3 = 9`, `5×5 = 25`, `10×10 = 100` px) with direct sub-pixel centroid readout (NO 10-bit PCA squeeze) on real published astrometry (Star S2 around Sgr A\*, Mars JPL, Asteroid 1566 Icarus), ballistic parabola, and random noise.
  - `Tetrahedron (A₄)` — 4 labeled vertices (`3 × 8 = 24` bits, lossless), discovers non-abelian group theory (associativity, identity, inverses, non-commutativity).
  - `Collatz / 3n+1` (`3n+1`, `5n+1`, `2n+1`) — blind term synthesis over `{f, ⊕, c₁}`.
  - `Ring Z/8Z`, `Field F₄`, `Galois Field F₁₂₅ = F₅³`, and `Integers Z / Rationals Q`.
- **Lean 4 deductive filter:** prunes derivable consequences (`T ⊢ φ`) and impossibilities (`T ⊢ ¬φ`) with 0 wasted empirical trials; exports self-contained Lean 4 core theorems verified against Lean 4.36.0.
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

*Интерактивный веб-прототип теоретико-модельного агента: слепое восстановление сигнатуры, редукт шумовых признаков, синтез формул (RCF, 1-джет, дискретные термы), дедуктивный фильтр Lean 4 без `sorry` и внешний справочник классических теорий.*
