import { describe, expect, it } from 'vitest';
import { FiniteAlgebraLabEngine } from '../src/engine/finiteAlgebra';

describe('Lab 2: Finite Decidable Worlds (Z/4Z vs Galois Field F4)', () => {
  it('completely learns Z/4Z, collapses |Aut| to 1, and proves existence of zero divisor', () => {
    const eng = new FiniteAlgebraLabEngine({ worldType: 'Z4', noiseFeature: false, seed: 42 });
    let guard = 0;
    while (!eng.isComplete() && guard < 40) {
      eng.stepAgent();
      guard++;
    }

    expect(eng.isComplete()).toBe(true);
    expect(eng.getC0()).not.toBeNull();
    expect(eng.getC1()).not.toBeNull();
    // In Z/4Z: |Aut(+)| = 2 (1 <-> 3), but full ring |Aut(+,*)| = 1!
    expect(eng.getAutSizeAddOnly()).toBe(2);
    expect(eng.getAutSizeFull()).toBe(1);

    const zd = eng.getHypotheses().find((h) => h.id === 'zero_divisor');
    const fi = eng.getHypotheses().find((h) => h.id === 'field_inverse');
    expect(zd?.status).toBe('accepted');
    expect(fi?.status).toBe('refuted');
    expect(eng.generateLean4()).toContain('has_zero_divisor');
  });

  it('completely learns F4, preserves Frobenius |Aut| = 2, and refutes zero divisors', () => {
    const eng = new FiniteAlgebraLabEngine({ worldType: 'F4', noiseFeature: false, seed: 42 });
    let guard = 0;
    while (!eng.isComplete() && guard < 40) {
      eng.stepAgent();
      guard++;
    }

    expect(eng.isComplete()).toBe(true);
    expect(eng.getC0()).not.toBeNull();
    expect(eng.getC1()).not.toBeNull();
    // In F4: Frobenius automorphism (α <-> α+1) preserves |Aut(F4)| = 2 forever!
    expect(eng.getAutSizeFull()).toBe(2);
    expect(eng.getDcl().length).toBe(2);

    const zd = eng.getHypotheses().find((h) => h.id === 'zero_divisor');
    const c2 = eng.getHypotheses().find((h) => h.id === 'char_2');
    const fi = eng.getHypotheses().find((h) => h.id === 'field_inverse');
    expect(zd?.status).toBe('refuted');
    expect(c2?.status).toBe('accepted');
    expect(fi?.status).toBe('accepted');
    expect(eng.getHypotheses().find((h) => h.id === 'assoc_f1')?.status).toBe('accepted');
    expect(eng.getHypotheses().find((h) => h.id === 'dist_f2_f1')?.status).toBe('accepted');
    expect(eng.getClassificationVerdict('ru').kind).toBe('f4');
    expect(eng.generateLean4()).toContain('no_zero_divisor');
  });

  it('emits binary receptor tape frames, locks unmatched schemas, and restricts probes in window_2 mode', () => {
    const eng = new FiniteAlgebraLabEngine({
      worldType: 'Z4',
      noiseFeature: false,
      horizon: 'window_2',
      seed: 42,
    });
    // Before any observation, all library schemas are locked awaiting signature symbols
    expect(eng.getHypotheses().every((h) => h.status === 'locked')).toBe(true);
    expect(eng.getVisibleIndices()).toEqual([0, 1]);

    eng.stepAgent();
    const frame = eng.getLastFrame();
    expect(frame).not.toBeNull();
    expect(frame!.slotA.filter((b) => b === 1).length).toBe(1);
    expect(frame!.slotB.filter((b) => b === 1).length).toBe(1);
    expect(frame!.slotOut.filter((b) => b === 1).length).toBe(1);

    // Single-op schemas unlock as soon as F1 appears; two-op schemas stay locked until F2 appears
    expect(eng.getHypotheses().find((h) => h.id === 'comm_add')?.status).not.toBe('locked');
    expect(eng.getHypotheses().find((h) => h.id === 'dist_f2_f1')?.status).toBe('locked');

    eng.shiftWindow(1);
    expect(eng.getVisibleIndices()).toEqual([1, 2]);
  });
});
