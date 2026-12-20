export type CartridgeId =
  | 'projective_cp1'
  | 'plane_inv'
  | 'kepler_custom'
  | 'tetrahedron'
  | 'loop_8'
  | 'collatz'
  | 'finite_z8'
  | 'galois_f125'
  | 'infinite_zq';

export type PlaneLawOption = 'central_inversion' | 'rotation_90' | 'mirror_axis' | 'attractor_snap';
export type CollatzLawOption = '3n+1' | '5n+1' | '2n+1';
export type KeplerPresetOption =
  | 's2_sgra'
  | 'mars_brahe'
  | 'icarus_jpl'
  | 'kepler_ellipse'
  | 'ballistic_parabola'
  | 'custom';
export type ZQWorldOption = 'Z' | 'Q' | 'Z_mixed';

export interface PlaneVisualState {
  kind: 'plane';
  law: PlaneLawOption;
  input: { x: number; y: number };
  output: { x: number; y: number };
  history: { ix: number; iy: number; ox: number; oy: number }[];
  ccdGrid?: { size: number; inCell: [number, number]; outCell: [number, number] };
  discoveredFocus?: { x: number; y: number };
  trueFocus?: { x: number; y: number };
  coordSpan?: number;
  preset?: KeplerPresetOption;
}

export interface ProjectivePointNode {
  idx: number;
  label: string;
  re: number;
  im: number;
  isInf?: boolean;
  sx: number;
  sy: number;
}

export interface ProjectiveVisualState {
  kind: 'projective';
  points: ProjectivePointNode[];
  quad: [number, number, number, number];
  noiseBit: number;
  v4OrbitLabels: string[];
}

export interface AlgebraVisualNode {
  idx: number;
  trueLabel: string;
  x: number;
  y: number;
  isActiveIn: boolean;
  isActiveOut: boolean;
}

export interface AlgebraVisualState {
  kind: 'algebra';
  title: string;
  nodes: AlgebraVisualNode[];
  lastOp: string;
  lastA: number;
  lastB: number;
  lastOut: number;
  lastFormulaTrue: string;
  extraMode?: ZQWorldOption;
}

export interface TetrahedronVisualState {
  kind: 'tetrahedron';
  permA: [number, number, number, number];
  permB: [number, number, number, number];
  permOut: [number, number, number, number];
  cycleA: string;
  cycleB: string;
  cycleOut: string;
  orderA: number;
  orderB: number;
  orderOut: number;
  rawBitsOut: string;
}

export type CartridgeVisualState =
  | PlaneVisualState
  | ProjectiveVisualState
  | AlgebraVisualState
  | TetrahedronVisualState;

export interface CartridgeStepResult {
  tick: number;
  /** Raw observable field vector of the external world */
  rawField: Float32Array;
  /** Discrete action index executed */
  actionId: number;
  /** Binary encoding of the motor command u_t sent from CNS to the world */
  motorBits: string;
  /** Strictly for God's Eye UI (never read by PCA or agent) */
  godsEyeLabel: string;
}

export interface WorldCartridge {
  readonly id: CartridgeId;
  readonly rawDim: number;
  readonly actionCount: number;
  readonly isPassive?: boolean;
  readonly titleRu: string;
  readonly titleEn: string;
  readonly subtitleRu: string;
  readonly subtitleEn: string;
  reset(): void;
  step(actionId: number): CartridgeStepResult;
  getActionLabel(actionId: number, lang: 'ru' | 'en'): string;
  getTrueSummary(lang: 'ru' | 'en'): string;
  getTrueDomainHint(): string;
  getVisualState(): CartridgeVisualState;
  setSubOption?(opt: string): void;
  getSubOption?(): string;
  readOpticalPair?(): { prev: [number, number]; next: [number, number] } | null;
  readInitialFrame?(): Float32Array;
  setDetectorGridSize?(size: 3 | 5 | 10): void;
  getDetectorGridSize?(): 3 | 5 | 10;
  setCustomPoints?(pts: [number, number][]): void;
  appendCustomPoint?(pt: [number, number]): void;
  getCustomPointsText?(): string;
}

export interface PCASnapshot {
  rawDim: number;
  bitsCount: number; // always 10
  eigenvalues: number[];
  explainedRatio: number[];
  totalExplained10: number;
  reconstructionMse: number;
  lastCodeBits: number[];
  lastCodeInt: number;
  uniqueCodesSeen: number;
  collisionCount: number;
  opticsActive: boolean;
}

export type TheoryPhase = 'accumulating' | 'packing' | 'testing' | 'confirmed';
export type AxiomStatus =
  | 'waiting_data'
  | 'testing'
  | 'confirmed_practice'
  | 'derived_lean'
  | 'impossible_lean'
  | 'refuted';

export interface LeanDeductionProof {
  kind: 'derived' | 'impossible';
  premiseIds: string[];
  sequent: string;
  sequentLatex: string;
  leanTheoremName: string;
  leanCode: string;
}

export type SynthMeta =
  | { kind: 'global_affine'; k: number; m: number }
  | { kind: 'piecewise_mod2'; ek: number; em: number; ok: number; om: number }
  | { kind: 'rcf_poly'; deg: number }
  | { kind: 'rcf_affine'; isPureTranslation: boolean };

export interface AxiomSchema {
  id: string;
  kind:
    | 'unary_transition'
    | 'binary_op'
    | 'two_binary_ops'
    | 'unary_and_binary'
    | 'temporal_action'
    | 'ternary_op'
    | 'mode2_synthesized';
  formula: string;
  latex: string;
  descRu: string;
  descEn: string;
  registryLawRu?: string;
  registryLawEn?: string;
  registryAnchorId?: string;
}

export interface RecognizedTheoryMatch {
  id: string;
  titleRu: string;
  titleEn: string;
  shortRu: string;
  shortEn: string;
  matchedLawsRu: string[];
  matchedLawsEn: string[];
  matchedCount: number;
  theoryAnchorId?: string;
}

export interface TheoryAxiomState {
  schema: AxiomSchema;
  status: AxiomStatus;
  trials: number;
  confirmTarget: number;
  /** Probabilistic confidence P(phi | D_t) in [0, 1] (0 on refutation/impossibility, 1 - 1/(trials+1) while unrefuted) */
  confidence: number;
  witness?: string;
  deduction?: LeanDeductionProof;
  synthMeta?: SynthMeta;
}

export interface PrimaryBitPair {
  tick: number;
  sentBits: string;
  receivedBits: string;
  codeInt: number;
  symbolicAtom: string;
}

export interface SensorLogEntry {
  tick: number;
  motorBits: string;
  rawSummary: string;
  rawFull: string;
  rawDim: number;
  pcaBits: string;
  codeInt: number;
  explainedPct: number;
  mse: number;
  actionLabelRu?: string;
  actionLabelEn?: string;
  godsEyeLabel?: string;
}

export interface DiagramNode {
  id: string;
  label: string;
  isConst?: 'c0' | 'c1';
  x: number;
  y: number;
  degree: number;
  isRecent: boolean;
}

export interface DiagramEdge {
  from: string;
  to: string;
  op: string;
  label: string;
  isRecent: boolean;
}

export interface PipelinePacket {
  tick: number;
  motorBits: string;
  motorReasonRu: string;
  motorReasonEn: string;
  rawPreview: number[];
  rawDim: number;
  pcaBits: number[];
  pcaCodeInt: number;
  explainedVar10: number;
  primaryAtomBits: string;
  symbolicFact: string;
  phaseAfter: TheoryPhase;
}

export interface NarrativeEntry {
  tick: number;
  phase: TheoryPhase;
  motorTextRu: string;
  motorTextEn: string;
  sensorTextRu: string;
  sensorTextEn: string;
  memoryTextRu: string;
  memoryTextEn: string;
  theoryTextRu: string;
  theoryTextEn: string;
  actionLabelRu?: string;
  actionLabelEn?: string;
  godsEyeLabel?: string;
  highlight?: 'packing_started' | 'axiom_confirmed' | 'axiom_refuted' | 'reduct' | 'optics';
}

export interface CommandDocEntry {
  id: number;
  codeBits: string;
  uses: number;
  reconstructedRu: string;
  reconstructedEn: string;
  trueLabelRu: string;
  trueLabelEn: string;
  isLastUsed: boolean;
}

export interface SignatureStep {
  tick: number;
  signature: string[];
  kind: 'init' | 'pack' | 'expand' | 'reduct';
  reasonRu: string;
  reasonEn: string;
}

/**
 * Single unified model & theory snapshot of the agent.
 */
export interface UniversalSnapshot {
  tick: number;
  cartridgeId: CartridgeId;
  pca: PCASnapshot;
  lastRawBits: number[];
  lastPacket: PipelinePacket | null;
  sensorLog: SensorLogEntry[];
  primaryPairs: PrimaryBitPair[];
  diagramNodes: DiagramNode[];
  diagramEdges: DiagramEdge[];
  diagramAtoms: string[];
  phase: TheoryPhase;
  factsCollected: number;
  factsRequiredForPacking: number;
  confirmTarget: number;
  signature: string[];
  signatureHistory: SignatureStep[];
  droppedFeatures: string[];
  autLabel: string;
  dclElements: string[];
  discoveries: string[];
  axioms: TheoryAxiomState[];
  leanPrunedCount: number;
  commandRegistry: CommandDocEntry[];
  narrative: NarrativeEntry[];
  opticsDepth: number;
  totalSymbols: number;
  isPassive: boolean;
  discoveryMode?: 'mode1_bank' | 'mode2_invention';
  detectorGrid?: { size: number; frame: number[]; centroid: [number, number] };
  recognizedTheory: RecognizedTheoryMatch | null;
  verdictBanner?: {
    status: 'law_found' | 'searching' | 'no_tame_law';
    textRu: string;
    textEn: string;
  };
}
