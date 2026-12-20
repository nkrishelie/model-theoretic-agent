import { NeuralCNS } from './cns';
import { Demiurge } from './demiurge';
import { MotorVector, ReceptorFrame, TickLogEntry, WorldConfig } from './types';
import { HiddenWorld } from './world';

export type ScenarioPresetId = 1 | 2 | 3 | 4;

export interface SimulationSnapshot {
  tick: number;
  config: WorldConfig;
  lastFrame: ReceptorFrame | null;
  lastMotor: MotorVector | null;
  cns: NeuralCNS;
  demiurge: Demiurge;
  logs: TickLogEntry[];
  lastSplitTick: number | null;
}

export class SimulationEngine {
  public world: HiddenWorld;
  public cns: NeuralCNS;
  public demiurge: Demiurge;
  public lastFrame: ReceptorFrame | null = null;
  public lastMotor: MotorVector | null = null;
  public logs: TickLogEntry[] = [];
  public lastSplitTick: number | null = null;
  private tickCount = 0;

  constructor(config: WorldConfig) {
    this.world = new HiddenWorld(config);
    this.cns = new NeuralCNS(config.seed + 101);
    this.demiurge = new Demiurge();
  }

  public updateWorldConfig(partial: Partial<WorldConfig>): void {
    this.world.updateConfig(partial);
  }

  public step(): void {
    this.tickCount++;
    const demState = this.demiurge.getState();

    // Handle pending top-down SPLIT(Ok) first
    let splitTriggered: string | undefined;
    if (demState.pendingSplit) {
      const target = demState.pendingSplit;
      const res = this.cns.splitCluster(target);
      if (res.splitEvent) {
        this.demiurge.applySplitRecomputation(
          res.recomputedAtoms,
          res.splitEvent.original,
          res.splitEvent.right,
          this.tickCount
        );
        splitTriggered = `${res.splitEvent.original} -> ${res.splitEvent.left}, ${res.splitEvent.right}`;
        this.lastSplitTick = this.tickCount;
      } else {
        demState.pendingSplit = null;
      }
    }

    // Decide whether this tick is babbling, active experiment, or passive observation
    let frame: ReceptorFrame;
    let phase: 'babble' | 'passive' | 'active' = 'passive';
    const subgoal = demState.pendingSubgoal;

    if (this.cns.isBabbling()) {
      phase = 'babble';
      const motor = this.cns.produceMotorCommand(null);
      this.lastMotor = motor;
      frame = this.world.stepActive(motor);
    } else if (subgoal) {
      phase = 'active';
      const motor = this.cns.produceMotorCommand(subgoal);
      this.lastMotor = motor;
      frame = this.world.stepActive(motor);
    } else {
      phase = 'passive';
      this.lastMotor = null;
      frame = this.world.stepPassive();
    }

    this.lastFrame = frame;

    // Bottom-up CNS observation
    const obs = this.cns.observe(frame);

    // Demiurge step
    const res = this.demiurge.step(obs);

    const factStr = obs.isMismatch
      ? 'MISMATCH (no solution)'
      : obs.atoms
          .filter((a) => !a.negated)
          .map((a) => `${a.predicate}(${a.args.join(',')})`)
          .join(', ') || 'silent';

    this.logs.unshift({
      tick: this.tickCount,
      phase,
      hypothesis: subgoal?.hypothesisId ?? '—',
      subgoal: subgoal ? subgoal.description : phase === 'babble' ? 'motor_babbling()' : 'passive_listen',
      fact: factStr,
      verdict: res.verdict,
      autSize: this.demiurge.getState().autSize,
      splitTriggered: splitTriggered ?? res.splitTriggered,
      reductTriggered: res.reductTriggered,
    });

    if (this.logs.length > 80) {
      this.logs.pop();
    }
  }

  public runTicks(n: number): void {
    for (let i = 0; i < n; i++) {
      this.step();
    }
  }

  public getTick(): number {
    return this.tickCount;
  }
}

export function getPresetConfig(preset: ScenarioPresetId): WorldConfig {
  switch (preset) {
    case 1:
      // Ring Z from scratch (with mixed predicate R!)
      return { worldType: 'Z', receptorMode: 'mixed', sigma: 0.08, noiseFeature: false, seed: 42 };
    case 2:
      // Bifurcation Z vs Q (starts in Q so active experiment discovers 1/2, or switchable to Z)
      return { worldType: 'Q', receptorMode: 'separate', sigma: 0.08, noiseFeature: false, seed: 77 };
    case 3:
      // Perceptual merge under high noise -> SPLIT(Ok)
      return { worldType: 'Z', receptorMode: 'separate', sigma: 0.55, noiseFeature: false, seed: 99 };
    case 4:
      // Conscious reduct: noise feature collapses |Aut|, Demiurge drops it
      return { worldType: 'Z', receptorMode: 'separate', sigma: 0.08, noiseFeature: true, seed: 123 };
  }
}
