import { describe, expect, it } from 'vitest';
import { AXIOM_LIBRARY } from '../src/engine/universal/axiomLibrary';
import { createCartridge } from '../src/engine/universal/cartridges';
import {
  CONFIRM_TRIALS_TARGET,
  FACTS_REQUIRED_FOR_PACKING,
  UniversalAgent,
} from '../src/engine/universal/universalAgent';

describe('Single-Theory Unified UniversalAgent (Full 6-Stage Pipeline)', () => {
  it('gates theory packing until FACTS_REQUIRED_FOR_PACKING (6) facts are collected, then confirms involution on Plane R^2', () => {
    const cart = createCartridge('plane_inv');
    expect('wire' in cart).toBe(false);
    const agent = new UniversalAgent(cart);

    // After 3 steps: still accumulating, axioms waiting_data, confidence = 0
    agent.runSteps(3);
    const early = agent.getSnapshot();
    expect(early.phase).toBe('accumulating');
    expect(early.factsCollected).toBeLessThan(FACTS_REQUIRED_FOR_PACKING);
    expect(early.axioms.every((a) => a.status === 'waiting_data')).toBe(true);
    expect(early.lastPacket?.motorBits.length).toBeGreaterThan(0);
    expect(early.lastPacket?.pcaBits.length).toBe(10);
    expect(early.primaryPairs.length).toBe(3);

    // After 24 steps: 5x5 binary CCD (50 bits) -> PCA 10 bits, involution confirmed by practice!
    agent.runSteps(21);
    const snap = agent.getSnapshot();
    expect(snap.pca.rawDim).toBe(50);
    expect(snap.pca.totalExplained10).toBeGreaterThan(0.75);
    expect(snap.commandRegistry.length).toBeGreaterThan(0);
    expect(snap.phase).toBe('confirmed');

    const inv = snap.axioms.find((a) => a.schema.id === 'u_involution')!;
    expect(inv.status).toBe('confirmed_practice');
    expect(inv.trials).toBeGreaterThanOrEqual(CONFIRM_TRIALS_TARGET);
    expect(inv.confidence).toBeGreaterThan(0.9);
  });

  it('verifies Z/8Z (10 bits exact, zero divisor) with a single unified theory', () => {
    const agentZ8 = new UniversalAgent(createCartridge('finite_z8'));
    agentZ8.runSteps(64);
    const snapZ8 = agentZ8.getSnapshot();
    expect(snapZ8.pca.rawDim).toBe(10);
    expect(snapZ8.axioms.find((a) => a.schema.id === 't_zero_div')?.status).toBe('confirmed_practice');
    expect(agentZ8.exportLean4()).toContain('UnifiedModelTheoreticAgent');
  });

  it('compresses F_125 (22-bit field -> 10-bit PCA), triggers optics, and confirms commutativity in single theory', () => {
    const agent = new UniversalAgent(createCartridge('galois_f125'));
    agent.runSteps(180);
    const snap = agent.getSnapshot();

    expect(snap.pca.rawDim).toBe(22);
    expect(snap.pca.totalExplained10).toBeLessThan(0.99);
    expect(snap.diagramNodes.length).toBeGreaterThan(15);
    expect(snap.axioms.find((a) => a.schema.id === 'b_comm')?.status).toBe('confirmed_practice');
  });

  it('discovers Mode II harmonic laws and derives Klein V_4 on Projective CP^1 after noise reduct', () => {
    const cart = createCartridge('projective_cp1');
    const agent = new UniversalAgent(cart);
    agent.runSteps(100);
    const snap = agent.getSnapshot();

    expect(snap.pca.rawDim).toBe(17);
    expect(snap.droppedFeatures).toContain('bit#16');
    expect(snap.discoveryMode).toBe('mode2_invention');
    expect(snap.signature).toContain('H');
    expect(snap.axioms.find((a) => a.schema.id === 'mode2_h_sym12')?.status).toBe('confirmed_practice');
    expect(snap.axioms.find((a) => a.schema.id === 'mode2_h_inv3')?.status).toBe('confirmed_practice');
    expect(snap.axioms.find((a) => a.schema.id === 'mode2_h_swap')?.status).toBe('confirmed_practice');
    expect(snap.axioms.find((a) => a.schema.id === 'h_klein_v4')?.status).toBe('derived_lean');
    expect(snap.axioms.find((a) => a.schema.id === 'h_klein_v4')?.trials).toBe(0);
    expect(snap.axioms.find((a) => a.schema.id === 'mode2_h_sym23')?.status).toBe('refuted');
    expect(snap.recognizedTheory?.id).toBe('projective_harmonic_v4');
  });

  it('splits unsplit non-functional mixed predicate R(x,y,z) in Mode II on Z_mixed', () => {
    const cart = createCartridge('infinite_zq');
    cart.setSubOption?.('Z_mixed');
    const agent = new UniversalAgent(cart);
    agent.runSteps(200);
    const snap = agent.getSnapshot();

    expect(snap.discoveryMode).toBe('mode2_invention');
    expect(snap.signature).toContain('R');
    expect(snap.signature).toContain('⊕_inv');
    expect(snap.signature).toContain('⊗_inv');
    const firstSplit = snap.signatureHistory.findIndex((h) => h.signature.includes('⊕_inv'));
    expect(firstSplit).toBeGreaterThan(0);
    expect(
      snap.signatureHistory.slice(firstSplit).every((h) => h.signature.includes('⊕_inv') && h.signature.includes('⊗_inv'))
    ).toBe(true);
    expect(snap.axioms.find((a) => a.schema.id === 'mode2_def_c0_c1')?.status).toBe('confirmed_practice');
    expect(snap.axioms.find((a) => a.schema.id === 'mode2_split_add')?.status).toBe('confirmed_practice');
    expect(snap.axioms.find((a) => a.schema.id === 'mode2_split_mul')?.status).toBe('confirmed_practice');
    expect(snap.axioms.find((a) => a.schema.id === 't_dist')?.status).toBe('confirmed_practice');
    expect(snap.recognizedTheory?.id).toBe('mixed_ring_definability');
  });

  it('separates Z vs Q via active unit divisibility axiom in InfiniteZQCartridge and NEVER falsely confirms zero divisors', () => {
    const cartZ = createCartridge('infinite_zq');
    cartZ.setSubOption?.('Z');
    expect('wire' in cartZ).toBe(false);
    const agentZ = new UniversalAgent(cartZ);
    agentZ.runSteps(100);
    const sZ = agentZ.getSnapshot();
    expect(sZ.axioms.find((a) => a.schema.id === 't_div_c1')?.status).toBe('refuted');
    expect(sZ.axioms.find((a) => a.schema.id === 't_zero_div')?.status).not.toBe('confirmed_practice');
    expect(sZ.axioms.find((a) => a.schema.id === 't_zero_div')?.trials).toBe(0);
    expect(sZ.recognizedTheory?.id).toBe('discrete_ring');

    const cartQ = createCartridge('infinite_zq');
    cartQ.setSubOption?.('Q');
    const agentQ = new UniversalAgent(cartQ);
    agentQ.runSteps(100);
    const sQ = agentQ.getSnapshot();
    expect(sQ.axioms.find((a) => a.schema.id === 't_div_c1')?.status).toBe('confirmed_practice');
    expect(sQ.axioms.find((a) => a.schema.id === 't_zero_div')?.status).not.toBe('confirmed_practice');
    expect(sQ.axioms.find((a) => a.schema.id === 't_zero_div')?.trials).toBe(0);
    expect(sQ.recognizedTheory?.id).toBe('divisible_ring');
  });

  it('discovers non-abelian group theory blindly on Tetrahedron A_4 rotations (4 labeled vertices, 24 bits)', () => {
    const cart = createCartridge('tetrahedron');
    expect('wire' in cart).toBe(false);
    const agent = new UniversalAgent(cart);
    agent.runSteps(100);
    const s = agent.getSnapshot();

    expect(s.pca.rawDim).toBe(24);
    expect(s.signature).toContain('⊕');
    expect(s.axioms.find((a) => a.schema.id === 'b_neutral')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'b_assoc')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'b_cancel')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'b_inverse')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'b_noncomm')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'b_comm')?.status).toBe('refuted');
    expect(s.recognizedTheory?.id).toBe('nonabelian_group');
  });

  it('catches the sparse counterexample on non-associative order-8 Loop (refutes b_assoc and b_comm)', () => {
    const cart = createCartridge('loop_8');
    const agent = new UniversalAgent(cart);
    agent.runSteps(64);
    const s = agent.getSnapshot();

    expect(s.pca.rawDim).toBe(10);
    expect(s.axioms.find((a) => a.schema.id === 'b_neutral')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'b_cancel')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'b_inverse')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'b_noncomm')?.status).toBe('confirmed_practice');
    expect(s.axioms.find((a) => a.schema.id === 'b_comm')?.status).toBe('refuted');
    expect(s.axioms.find((a) => a.schema.id === 'b_assoc')?.status).toBe('refuted');
    expect(s.discoveryMode).toBe('mode2_invention');
    expect(s.axioms.find((a) => a.schema.id === 'mode2_bin_exp2')?.status).toBe('confirmed_practice');
    expect(s.recognizedTheory?.id).toBe('nonassoc_loop');
  });

  it('has NO hardcoded 3x+1 schema in AXIOM_LIBRARY and blind-synthesizes 3n+1, 5n+1, and 2n+1', () => {
    expect(AXIOM_LIBRARY.some((a) => a.id === 'ub_piecewise_parity')).toBe(false);
    expect(AXIOM_LIBRARY.some((a) => a.formula.includes('3x') || a.formula.includes('x⊕x⊕x'))).toBe(false);

    // 1. 3n+1 (Collatz)
    const cart3 = createCartridge('collatz');
    expect('wire' in cart3).toBe(false);
    const agent3 = new UniversalAgent(cart3);

    agent3.runSteps(8);
    const s1 = agent3.getSnapshot();
    expect(s1.signature).toContain('f(x)');
    expect(s1.signature).not.toContain('⊕');
    expect(s1.phase).toBe('testing');
    expect(s1.axioms[0].confidence).toBeGreaterThanOrEqual(s1.axioms[s1.axioms.length - 1].confidence);
    // Pruned preemptively by Lean 4 from u_cycle3 (0 wasted empirical trials!)
    expect(s1.axioms.find((a) => a.schema.id === 'u_involution')?.status).toBe('impossible_lean');
    expect(s1.axioms.find((a) => a.schema.id === 'u_involution')?.trials).toBe(0);

    agent3.runSteps(92);
    const s2 = agent3.getSnapshot();
    expect(s2.signature).toContain('f(x)');
    expect(s2.signature).toContain('⊕');
    expect(s2.factsCollected).toBeGreaterThanOrEqual(95);
    expect(s2.phase).toBe('confirmed');
    const pw3 = s2.axioms.find((a) => a.schema.id === 'synth_piecewise_mod2');
    expect(pw3?.status).toBe('confirmed_practice');
    expect(pw3?.schema.formula).toContain('x ⊕ x ⊕ x ⊕ c₁');

    for (const id of [
      'b_assoc',
      'b_comm',
      'b_cancel',
      'u_cycle3',
      'ub_atom_indecomposable',
      'ub_torsion_free',
      'ub_orbit_attractor',
    ]) {
      expect(s2.axioms.find((a) => a.schema.id === id)?.status, id).toBe('confirmed_practice');
    }
    expect(s2.axioms.find((a) => a.schema.id === 'u_no_fixed')?.status).toBe('derived_lean');
    expect(s2.axioms.find((a) => a.schema.id === 'u_fixed_point')?.status).toBe('impossible_lean');

    // 2. 5n+1 (synthesized with ZERO code change!)
    const cart5 = createCartridge('collatz');
    cart5.setSubOption?.('5n+1');
    const agent5 = new UniversalAgent(cart5);
    agent5.runSteps(120);
    const s5 = agent5.getSnapshot();
    const pw5 = s5.axioms.find((a) => a.schema.id === 'synth_piecewise_mod2');
    expect(pw5?.status).toBe('confirmed_practice');
    expect(pw5?.schema.formula).toContain('5x ⊕ c₁');

    // 3. Global affine 2n+1 (synthesizes Tier 1 global term instead of piecewise!)
    const cart2 = createCartridge('collatz');
    cart2.setSubOption?.('2n+1');
    const agent2 = new UniversalAgent(cart2);
    agent2.runSteps(120);
    const s2g = agent2.getSnapshot();
    const g2 = s2g.axioms.find((a) => a.schema.id === 'synth_global_affine');
    expect(g2?.status).toBe('confirmed_practice');
    expect(g2?.schema.formula).toContain('x ⊕ x ⊕ c₁');
  });

  it('refutes linear step on true Kepler orbit and discovers 1st & 2nd Kepler laws + hidden focus in RCF', () => {
    const cart = createCartridge('kepler_custom');
    cart.setSubOption?.('kepler_ellipse');
    const agent = new UniversalAgent(cart);
    agent.runSteps(40);
    const snap = agent.getSnapshot();

    expect(snap.signature).toContain('+');
    expect(snap.signature).toContain('·');
    expect(snap.signature).toContain('c_focus');
    expect(snap.verdictBanner?.status).toBe('law_found');

    // Unequal Kepler speed refutes affine step matrix!
    expect(snap.axioms.find((a) => a.schema.id === 'synth_lin_affine_step')?.status).toBe('refuted');
    // Kepler 1st Law (ellipse) & 2nd Law (equal areas) confirmed out-of-sample!
    const conic = snap.axioms.find((a) => a.schema.id === 'synth_rcf_conic');
    expect(conic?.status).toBe('confirmed_practice');
    expect(conic?.schema.descRu).toContain('эллиптический');

    const area = snap.axioms.find((a) => a.schema.id === 'synth_rcf_equal_areas');
    expect(area?.status).toBe('confirmed_practice');

    // Verify recovered focus matches the true hidden Sun focus!
    const df = agent.getDiscoveredFocus();
    const vs = cart.getVisualState() as { trueFocus?: { x: number; y: number }; coordSpan?: number };
    expect(df).toBeDefined();
    expect(vs.trueFocus).toBeDefined();
    const sp = vs.coordSpan || 1;
    expect(Math.hypot(df!.x / sp - vs.trueFocus!.x, df!.y / sp - vs.trueFocus!.y)).toBeLessThan(0.03);
  });

  it('handles user-supplied custom points cleanly in RCF synthesizer', () => {
    const cart = createCartridge('kepler_custom');
    const pts: [number, number][] = [];
    for (let t = 0; t < 24; t++) {
      const ang = t * 0.25;
      pts.push([0.6 * Math.cos(ang), 0.4 * Math.sin(ang)]);
    }
    cart.setCustomPoints?.(pts);
    const agent = new UniversalAgent(cart);
    agent.runSteps(22);
    const snap = agent.getSnapshot();
    expect(snap.axioms.find((a) => a.schema.id === 'synth_rcf_conic')?.status).toBe('confirmed_practice');
  });
});
