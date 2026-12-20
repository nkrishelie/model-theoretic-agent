import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createCartridge } from '../src/engine/universal/cartridges';
import { CLASSICAL_THEORY_CATALOG } from '../src/engine/universal/theoryRegistry';
import { CartridgeId } from '../src/engine/universal/types';
import { UniversalAgent } from '../src/engine/universal/universalAgent';

const LEAN_BIN = '/home/nkrishelie/.elan/toolchains/leanprover--lean4---v4.36.0/bin/lean';

function runLeanCheck(code: string): { status: number | null; stderr: string; stdout: string } {
  const res = spawnSync(LEAN_BIN, ['--stdin'], {
    input: code,
    encoding: 'utf-8',
    timeout: 15000,
  });
  return { status: res.status, stderr: res.stderr ?? '', stdout: res.stdout ?? '' };
}

describe('Lean 4 Deductive Filter (Pruning Redundant & Impossible Checks)', () => {
  it('Plane R^2 central inversion prunes u_order4 as derived_lean and u_cycle3/u_no_fixed as impossible_lean (0 trials)', () => {
    const cart = createCartridge('plane_inv');
    cart.setSubOption?.('central_inversion');
    const agent = new UniversalAgent(cart);

    // Mid-way (testing phase)
    agent.runSteps(14);
    const sMid = agent.getSnapshot();
    const ord4Mid = sMid.axioms.find((a) => a.schema.id === 'u_order4');
    const invMid = sMid.axioms.find((a) => a.schema.id === 'u_involution');
    expect(invMid?.status === 'testing' || invMid?.status === 'confirmed_practice').toBe(true);
    expect(ord4Mid?.status).toBe('derived_lean');
    expect(ord4Mid?.trials).toBe(0);
    expect(ord4Mid?.confidence).toBeCloseTo(invMid!.confidence, 6);

    // Confirmed phase
    agent.runSteps(10);
    const s = agent.getSnapshot();
    expect(s.phase).toBe('confirmed');
    expect(s.axioms.find((a) => a.schema.id === 'u_order4')?.status).toBe('derived_lean');
    expect(s.axioms.find((a) => a.schema.id === 'u_order4')?.trials).toBe(0);
    expect(s.axioms.find((a) => a.schema.id === 'u_cycle3')?.status).toBe('impossible_lean');
    expect(s.axioms.find((a) => a.schema.id === 'u_cycle3')?.trials).toBe(0);
    expect(s.axioms.find((a) => a.schema.id === 'u_no_fixed')?.status).toBe('impossible_lean');
    expect(s.axioms.find((a) => a.schema.id === 'u_no_fixed')?.trials).toBe(0);
    expect(s.axioms.filter((a) => a.status === 'waiting_data').length).toBe(0);
    expect(s.leanPrunedCount).toBeGreaterThanOrEqual(3);
  });

  it('Plane R^2 rotation_90 refutes u_involution so u_order4 is NOT pruned and runs empirically (9/10 on 10-bit PCA)', () => {
    const cart = createCartridge('plane_inv');
    cart.setSubOption?.('rotation_90');
    const agent = new UniversalAgent(cart);
    agent.runSteps(40);
    const s = agent.getSnapshot();

    expect(s.axioms.find((a) => a.schema.id === 'u_involution')?.status).toBe('refuted');
    const ord4 = s.axioms.find((a) => a.schema.id === 'u_order4');
    expect(ord4?.status === 'testing' || ord4?.status === 'confirmed_practice').toBe(true);
    expect(ord4?.trials).toBeGreaterThan(0);
    expect(s.axioms.find((a) => a.schema.id === 'u_cycle3')?.status).toBe('impossible_lean');
  });

  it('Plane R^2 attractor_snap derives u_fixed_point and prunes involution/order4/no_fixed/cycle3', () => {
    const cart = createCartridge('plane_inv');
    cart.setSubOption?.('attractor_snap');
    const agent = new UniversalAgent(cart);
    agent.runSteps(35);
    const s = agent.getSnapshot();

    expect(s.axioms.find((a) => a.schema.id === 'u_idempotent')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'u_fixed_point')?.status).toBe('derived_lean');
    expect(s.axioms.find((a) => a.schema.id === 'u_no_fixed')?.status).toBe('impossible_lean');
    expect(s.axioms.find((a) => a.schema.id === 'u_cycle3')?.status).toBe('impossible_lean');
    expect(s.axioms.find((a) => a.schema.id === 'u_involution')?.status).toBe('impossible_lean');
    expect(s.axioms.find((a) => a.schema.id === 'u_order4')?.status).toBe('impossible_lean');
  });

  it('Finite rings Z/8Z and F_4 derive absorber via Lean 4 (0 trials); F_4 prunes unit halving by char 2', () => {
    const agentZ8 = new UniversalAgent(createCartridge('finite_z8'));
    agentZ8.runSteps(64);
    const sZ8 = agentZ8.getSnapshot();
    const absZ8 = sZ8.axioms.find((a) => a.schema.id === 't_absorber');
    expect(absZ8?.status).toBe('derived_lean');
    expect(absZ8?.trials).toBe(0);

    const agentF4 = new UniversalAgent(createCartridge('finite_f4'));
    agentF4.runSteps(32);
    const sF4 = agentF4.getSnapshot();
    const absF4 = sF4.axioms.find((a) => a.schema.id === 't_absorber');
    expect(absF4?.status).toBe('derived_lean');
    expect(absF4?.trials).toBe(0);

    const divF4 = sF4.axioms.find((a) => a.schema.id === 't_div_c1');
    expect(divF4?.status).toBe('impossible_lean');
    expect(divF4?.trials).toBe(0);

    // Commutative rings/fields prune b_noncomm via Lean 4 lean_bin_comm_not_noncomm
    expect(sZ8.axioms.find((a) => a.schema.id === 'b_noncomm')?.status).toBe('impossible_lean');
    expect(sZ8.axioms.find((a) => a.schema.id === 'b_noncomm')?.trials).toBe(0);
    expect(sF4.axioms.find((a) => a.schema.id === 'b_noncomm')?.status).toBe('impossible_lean');
    expect(sF4.axioms.find((a) => a.schema.id === 'b_noncomm')?.trials).toBe(0);
  });

  it('RCF ballistic_parabola marks synth_rcf_conic as derived_lean from explicit polynomial y = P_2(x)', () => {
    const cart = createCartridge('kepler_custom');
    cart.setSubOption?.('ballistic_parabola');
    const agent = new UniversalAgent(cart);
    agent.runSteps(30);
    const s = agent.getSnapshot();

    expect(s.axioms.find((a) => a.schema.id === 'synth_rcf_poly_fn')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'synth_rcf_conic')?.status).toBe('derived_lean');
  });

  it('Room [0,1]^2 uses pure FO R_T -> delta expansion (no Aff, no arity mismatch) and prunes act_global_comm via Lean 4', () => {
    const cart = createCartridge('mini_room');
    const agent = new UniversalAgent(cart);
    agent.runSteps(100);
    const s = agent.getSnapshot();

    expect(s.droppedFeatures).toContain('bit#39');
    expect(s.signature).toContain('R_T');
    expect(s.signature).toContain('δ');
    expect(s.axioms.some((a) => a.schema.formula.includes('Aff'))).toBe(false);
    expect(s.axioms.some((a) => a.schema.formula.includes('Affected'))).toBe(false);
    expect(s.axioms.find((a) => a.schema.id === 'act_deterministic')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'act_reversible')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'act_involutive_toggle')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'act_noncomm_gate')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'act_global_comm')?.status).toBe('impossible_lean');
    expect(s.axioms.find((a) => a.schema.id === 'act_global_comm')?.trials).toBe(0);
    expect(s.signatureHistory.some((st) => st.signature.includes('δ'))).toBe(true);
  });

  it('Passive 10x10 (100 px) Telescope has NO coordinate side-channel, fails on coarse 9 px, succeeds on 100 px, and links all axioms to encyclopedia', () => {
    const validAnchors = new Set<string>();
    for (const th of CLASSICAL_THEORY_CATALOG) {
      validAnchors.add(th.id);
      for (const ax of th.axioms) validAnchors.add(ax.anchorId);
    }

    // 1. Coarse 3x3 (9 px) detector CANNOT resolve Kepler's laws on S2!
    const cart9 = createCartridge('kepler_custom');
    expect('readOpticalPair' in cart9).toBe(false);
    cart9.setSubOption?.('s2_sgra');
    cart9.setDetectorGridSize?.(3);
    const agent9 = new UniversalAgent(cart9);
    agent9.runSteps(40);
    const s9 = agent9.getSnapshot();
    expect(s9.detectorGrid?.size).toBe(3);
    expect(s9.pca.rawDim).toBe(9);
    expect(s9.recognizedTheory?.id ?? null).not.toBe('celestial_kepler');

    // 2. Upgraded 10x10 (100 px) detector resolves real S2 (Sgr A*), Mars, and Icarus directly (NO 10-bit squeeze!)
    for (const preset of ['s2_sgra', 'mars_brahe', 'icarus_jpl'] as const) {
      const cart = createCartridge('kepler_custom');
      expect('readOpticalPair' in cart).toBe(false);
      cart.setSubOption?.(preset);
      cart.setDetectorGridSize?.(10);
      const agent = new UniversalAgent(cart);
      agent.runSteps(40);
      const s = agent.getSnapshot();

      expect(s.isPassive, preset).toBe(true);
      expect(s.detectorGrid?.size, preset).toBe(10);
      expect(s.pca.rawDim, preset).toBe(100);
      expect(s.axioms.find((a) => a.schema.id === 'synth_lin_affine_step')?.status, preset).toBe('refuted');
      expect(s.axioms.find((a) => a.schema.id === 'synth_rcf_conic')?.status, preset).toBe('confirmed_practice');
      expect(s.axioms.find((a) => a.schema.id === 'synth_rcf_equal_areas')?.status, preset).toBe('confirmed_practice');
      const df = agent.getDiscoveredFocus();
      expect(df, preset).toBeDefined();
      expect(Math.hypot(df!.x, df!.y), preset).toBeLessThan(0.015);
      expect(s.recognizedTheory?.id, preset).toBe('celestial_kepler');
      expect(validAnchors.has(s.recognizedTheory!.theoryAnchorId!), preset).toBe(true);
      for (const ax of s.axioms) {
        if ((ax.status === 'confirmed_practice' || ax.status === 'derived_lean') && ax.schema.registryAnchorId) {
          expect(validAnchors.has(ax.schema.registryAnchorId), `${preset}:${ax.schema.id}`).toBe(true);
        }
      }
    }
  });

  it('compiles exported Lean 4 code with ZERO sorry in real Lean 4.36.0 across all cartridges', () => {
    if (!fs.existsSync(LEAN_BIN)) {
      console.warn('Lean 4.36.0 binary not found, skipping kernel verification');
      return;
    }

    const cases: { id: CartridgeId; sub?: string; steps: number; expectTheorem: boolean }[] = [
      { id: 'plane_inv', sub: 'central_inversion', steps: 24, expectTheorem: true },
      { id: 'plane_inv', sub: 'rotation_90', steps: 40, expectTheorem: true },
      { id: 'plane_inv', sub: 'mirror_axis', steps: 24, expectTheorem: true },
      { id: 'plane_inv', sub: 'attractor_snap', steps: 35, expectTheorem: true },
      { id: 'collatz', sub: '3n+1', steps: 100, expectTheorem: true },
      { id: 'collatz', sub: '5n+1', steps: 120, expectTheorem: true },
      { id: 'collatz', sub: '2n+1', steps: 120, expectTheorem: true },
      { id: 'finite_z8', steps: 64, expectTheorem: true },
      { id: 'finite_f4', steps: 32, expectTheorem: true },
      { id: 'tetrahedron', steps: 100, expectTheorem: false },
      { id: 'loop_8', steps: 64, expectTheorem: false },
      { id: 'galois_f125', steps: 180, expectTheorem: false },
      { id: 'infinite_zq', sub: 'Z', steps: 28, expectTheorem: false },
      { id: 'infinite_zq', sub: 'Q', steps: 28, expectTheorem: false },
      { id: 'mini_room', steps: 100, expectTheorem: true },
      { id: 'kepler_custom', sub: 'kepler_ellipse', steps: 40, expectTheorem: false },
      { id: 'kepler_custom', sub: 'ballistic_parabola', steps: 30, expectTheorem: true },
      { id: 'kepler_custom', sub: 'random_noise', steps: 30, expectTheorem: false },
    ];

    for (const c of cases) {
      const cart = createCartridge(c.id);
      if (c.sub) cart.setSubOption?.(c.sub);
      const agent = new UniversalAgent(cart);
      agent.runSteps(c.steps);
      const code = agent.exportLean4();
      const label = `${c.id}${c.sub ? `(${c.sub})` : ''}`;

      expect(code, label).not.toMatch(/\bsorry\b/);
      if (c.expectTheorem) {
        expect(code, label).toContain('theorem ');
      }
      const res = runLeanCheck(code);
      expect(res.status, `${label}\nSTDERR:\n${res.stderr}\nSTDOUT:\n${res.stdout}\nCODE:\n${code}`).toBe(0);
    }
  });
});
