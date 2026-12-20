export type WorldType = 'Z' | 'Q';
export type ReceptorMode = 'separate' | 'mixed';
export type Language = 'ru' | 'en';

export interface WorldConfig {
  worldType: WorldType;
  receptorMode: ReceptorMode;
  sigma: number;
  noiseFeature: boolean;
  seed: number;
}

export interface GodsEyeInfo {
  x: string;
  y: string;
  z: string;
  op: '+' | '*' | 'mismatch';
  noiseColor?: number;
}

/**
 * Strict World -> CNS interface.
 * Contains NO numeric values, NO operation names, NO term trees, NO truth oracle.
 */
export interface ReceptorFrame {
  tick: number;
  slots: [Float32Array, Float32Array, Float32Array];
  channelFlag: number; // 0 or 1 in separate mode; always 0 in mixed mode
  noiseColor: number | null; // 0 or 1 when noiseFeature is active, else null
  isMismatch: boolean;
  isActiveResponse: boolean;
  /** Strictly for UI "God's Eye" inspection; never read by CNS or Demiurge */
  godsEye: GodsEyeInfo;
}

/**
 * Strict CNS -> World effector interface.
 */
export interface MotorVector {
  vec: Float32Array; // 8-dim continuous motor command from InvNet / babbling
}

export interface DiagramAtom {
  id: string;
  tick: number;
  predicate: string; // e.g. 'R1', 'R2', 'C_noise'
  args: string[]; // e.g. ['O0', 'O1', 'O2']
  negated: boolean;
  source: 'passive' | 'active';
}

export interface LatentPoint {
  id: string;
  tick: number;
  symbol: string;
  coords: [number, number, number]; // 3D latent vector (2D projected in UI)
  slotIndex: 0 | 1 | 2;
  trueLabel?: string; // only for God's Eye visualization
}

export interface ClusterInfo {
  symbol: string;
  centroidLatent: [number, number, number];
  centroidRaw: Float32Array;
  count: number;
  radius: number;
}

export interface RelationRegion {
  name: string;
  channelHint: number;
  centroid: Float32Array; // 3D latent triple summary
  count: number;
}

export interface CNSObservation {
  tick: number;
  atoms: DiagramAtom[];
  observedSymbols: [string, string, string] | null;
  isMismatch: boolean;
  isActiveResponse: boolean;
  splitEvent: { original: string; left: string; right: string } | null;
  babblingActive: boolean;
}

export interface FunctionDef {
  symbol: string; // e.g. 'F_add', 'F_mul'
  fromPredicate: string;
  arity: number;
  table: Record<string, string>; // "O0,O1" -> "O2"
  conflicts: number;
}

export interface ConstantDef {
  symbol: string; // e.g. 'c0', 'c1'
  objectSymbol: string; // e.g. 'O0'
  role: 'additive_identity' | 'multiplicative_identity' | 'unique_orbit';
}

export interface SignatureSnapshot {
  step: number;
  tick: number;
  constants: string[];
  predicates: string[];
  functions: string[];
  autSize: number;
  orbitCount: number;
  event: string;
}

export type HypothesisStatus = 'candidate' | 'testing' | 'accepted' | 'refuted';

export interface Hypothesis {
  id: string;
  nameKey: string;
  formulaLatex: string;
  status: HypothesisStatus;
  deductionSteps: string[];
  predictionSymbol?: string;
  evidenceCount: number;
  refutedAtTick?: number;
}

export interface HenkinTerm {
  term: string;
  classRep: string; // object symbol O_k
  predicted: boolean;
  verified: boolean;
}

export interface SubgoalRequest {
  kind: 'compose' | 'solve_double';
  predicate: string;
  arg0: string; // O_i
  arg1: string; // O_j (or target for solve_double)
  expectedSymbol?: string;
  hypothesisId?: string;
  description: string;
}

export interface TickLogEntry {
  tick: number;
  phase: 'babble' | 'passive' | 'active';
  hypothesis: string;
  subgoal: string;
  fact: string;
  verdict: string;
  autSize: number;
  splitTriggered?: string;
  reductTriggered?: string;
}

export interface DemiurgeState {
  diagram: DiagramAtom[];
  knownObjects: string[];
  functions: FunctionDef[];
  constants: ConstantDef[];
  noisePredicates: string[];
  droppedPredicates: string[];
  autSize: number;
  orbits: string[][];
  signatureHistory: SignatureSnapshot[];
  hypotheses: Hypothesis[];
  henkinTerms: HenkinTerm[];
  pendingSubgoal: SubgoalRequest | null;
  pendingSplit: string | null;
  theoryAxioms: string[];
}
