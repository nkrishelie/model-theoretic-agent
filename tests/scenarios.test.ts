import { describe, expect, it } from 'vitest';
import { generateLean4Module } from '../src/engine/leanExport';
import { getPresetConfig, SimulationEngine } from '../src/engine/simulation';

describe('Model-Theoretic Agent Acceptance Scenarios', () => {
  it('Scenario 1: Discovers ring Z from scratch (including mixed predicate R) and builds Henkin terms', () => {
    const sim = new SimulationEngine(getPresetConfig(1));
    sim.runTicks(90);

    const state = sim.demiurge.getState();
    const fnSymbols = state.functions.map((f) => f.symbol);
    expect(fnSymbols).toContain('F_add');
    expect(fnSymbols).toContain('F_mul');

    const constSymbols = state.constants.map((c) => c.symbol);
    expect(constSymbols).toContain('c0');
    expect(constSymbols).toContain('c1');

    expect(state.henkinTerms.length).toBeGreaterThanOrEqual(2);

    const lean = generateLean4Module(state, 'Z');
    expect(lean).toContain('structure DiscoveredSignature');
    expect(lean).toContain('F_add');
  });

  it('Scenario 2: Bifurcates Z and Q via active experiment y + y = c1', () => {
    // Run in Z -> should refute div_c1
    const simZ = new SimulationEngine({
      worldType: 'Z',
      receptorMode: 'separate',
      sigma: 0.05,
      noiseFeature: false,
      seed: 77,
    });
    simZ.runTicks(80);
    const divZ = simZ.demiurge.getState().hypotheses.find((h) => h.id === 'div_c1');
    expect(divZ?.status).toBe('refuted');

    // Run in Q -> should accept div_c1
    const simQ = new SimulationEngine({
      worldType: 'Q',
      receptorMode: 'separate',
      sigma: 0.05,
      noiseFeature: false,
      seed: 77,
    });
    simQ.runTicks(80);
    const divQ = simQ.demiurge.getState().hypotheses.find((h) => h.id === 'div_c1');
    expect(divQ?.status).toBe('accepted');
  });

  it('Scenario 3: Fixes CNS perceptual merge via top-down SPLIT(Ok) under high noise', () => {
    const sim = new SimulationEngine(getPresetConfig(3));
    // Set a loose latent radius to guarantee a noisy merge occurs before split
    sim.cns.setMergeThreshold(0.65);
    sim.runTicks(90);

    const hadSplit = sim.logs.some((l) => Boolean(l.splitTriggered)) || sim.lastSplitTick !== null;
    expect(hadSplit).toBe(true);
  });

  it('Scenario 4: Performs conscious reduct of noise feature and restores |Aut|', () => {
    const sim = new SimulationEngine(getPresetConfig(4));
    sim.runTicks(50);

    const state = sim.demiurge.getState();
    const hadReduct =
      state.droppedPredicates.includes('Tag0') || state.droppedPredicates.includes('Tag1');
    expect(hadReduct).toBe(true);
    expect(state.autSize).toBeGreaterThan(1);
  });
});
