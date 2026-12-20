import { describe, expect, it } from 'vitest';
import { PlaneCNS } from '../src/engine/planeCNS';
import { PlaneDemiurge } from '../src/engine/planeDemiurge';
import { PlaneLawId, PlaneWorld } from '../src/engine/planeWorld';

function runAgentOnBinaryRetina(law: PlaneLawId, steps = 14, noiseFlash = false) {
  const world = new PlaneWorld({
    law,
    sigma: 0,
    noiseFlash,
    allowMotorShift: false,
    offsetCenter: false,
    seed: 101,
  });
  const cns = new PlaneCNS();
  const dem = new PlaneDemiurge();

  for (let i = 0; i < steps; i++) {
    const plan = dem.planNextProbe(cns);
    const ev = world.stepAgentProbe(plan.targetCell);
    const obs = cns.observe(ev);
    dem.step(obs, cns);
  }
  return { world, cns, dem };
}

describe('Lab 1: Continuous Plane + 5x5 Binary Retina ({0,1}^25) + MT Engine', () => {
  it('discovers involution f(f(x))=x and unique c0 ∈ dcl(∅) for central_inversion without coordinates', () => {
    const { dem } = runAgentOnBinaryRetina('central_inversion', 14);
    const inv = dem.getHypotheses().find((h) => h.id === 'involution');
    expect(inv?.status).toBe('accepted');
    expect(dem.getConstantC0()).not.toBeNull();
  });

  it('distinguishes mirror_axis via definable Fix(x) (M^eq) without breaking axis symmetry', () => {
    const { dem } = runAgentOnBinaryRetina('mirror_axis', 18);
    const inv = dem.getHypotheses().find((h) => h.id === 'involution');
    expect(inv?.status).toBe('accepted');
    expect(dem.hasFixAxis()).toBe(true);
    expect(dem.getConstantC0()).toBeNull();
  });

  it('discovers order-4 cycle f^4(x)=x for rotation_90 strictly from path closures', () => {
    const { dem } = runAgentOnBinaryRetina('rotation_90', 14);
    const ord4 = dem.getHypotheses().find((h) => h.id === 'order4');
    expect(ord4?.status).toBe('accepted');
  });

  it('collapses |Aut| to lattice symmetries and accepts isometry when motor shift N(x,y) is enabled', () => {
    const { world, cns, dem } = runAgentOnBinaryRetina('central_inversion', 14);
    const pairs = world.sweepAllNeighbors();
    const adjAtoms = cns.observeNeighborPairs(pairs, world.getTick());
    dem.ingestNeighborAtoms(adjAtoms, world.getTick());

    expect(dem.hasAdjacency()).toBe(true);
    expect(dem.getAutNumeric()).not.toBeNull();
    expect(dem.getAutNumeric()!).toBeLessThanOrEqual(8);

    const iso = dem.getHypotheses().find((h) => h.id === 'isometry');
    expect(iso?.status).toBe('accepted');
  });

  it('performs conscious reduct of irrelevant Flash bit', () => {
    const { dem } = runAgentOnBinaryRetina('central_inversion', 12, true);
    expect(dem.isFlashDropped()).toBe(true);
  });

  it('adapts via dynamic reduct when world physics switches live from central_inversion to rotation_90', () => {
    const { world, cns, dem } = runAgentOnBinaryRetina('central_inversion', 12);
    expect(dem.getHypotheses().find((h) => h.id === 'involution')?.status).toBe('accepted');

    // Switch physics ON THE FLY without wiping memory
    world.setLawKeepMemory('rotation_90');
    for (let i = 0; i < 16; i++) {
      const plan = dem.planNextProbe(cns);
      const ev = world.stepAgentProbe(plan.targetCell);
      const obs = cns.observe(ev);
      dem.step(obs, cns);
    }

    const stages = dem.getSignatureStages();
    expect(stages.some((s) => s.event.includes('Reduct'))).toBe(true);
    expect(dem.getHypotheses().find((h) => h.id === 'order4')?.status).toBe('accepted');
  });

  it('drops c0 on live switch to attractor_snap and forms M/ker(f) attractor basins', () => {
    const { world, cns, dem } = runAgentOnBinaryRetina('central_inversion', 12);
    expect(dem.getConstantC0()).not.toBeNull();

    world.setLawKeepMemory('attractor_snap');
    for (let i = 0; i < 25; i++) {
      const plan = dem.planNextProbe(cns);
      const ev = world.stepAgentProbe(plan.targetCell);
      const obs = cns.observe(ev);
      dem.step(obs, cns);
    }

    expect(dem.getConstantC0()).toBeNull();
    expect(dem.getSummary('ru')).toContain('Бассейны');
  });

  it('detects sub-pixel resolution limit under offsetCenter and switches to M^eq micro-shifts', () => {
    const world = new PlaneWorld({
      law: 'central_inversion',
      sigma: 0,
      noiseFlash: false,
      allowMotorShift: false,
      offsetCenter: true,
      superResolution: false,
      seed: 101,
    });
    const cns = new PlaneCNS();
    const dem = new PlaneDemiurge();

    for (let i = 0; i < 40; i++) {
      const plan = dem.planNextProbe(cns);
      const ev = world.stepAgentProbe(plan.targetCell);
      const obs = cns.observe(ev);
      dem.step(obs, cns);
    }

    const detected =
      dem.needsSuperResolution() ||
      dem.getSignatureStages().some((s) => s.event.includes('сверхразрешение'));
    expect(detected).toBe(true);

    // Enable superResolution micro-shifts and run 60 more steps
    world.updateConfig({ superResolution: true });
    dem.setSuperResolution(true);
    for (let i = 0; i < 60; i++) {
      const plan = dem.planNextProbe(cns);
      const ev = world.stepAgentProbe(plan.targetCell);
      const obs = cns.observe(ev);
      dem.step(obs, cns);
    }

    const fineCount = dem.getRespTable().filter(([a]) => a.includes('·')).length;
    expect(fineCount).toBeGreaterThanOrEqual(5);
  });
});
