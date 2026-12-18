export type TeardownMode = 'autopsia' | 'cirurgico' | 'salvage';

export type GCodeId =
  | 'G01' | 'G02' | 'G03' | 'G04' | 'G05' | 'G06' | 'G07' | 'G08'
  | 'G09' | 'G10' | 'G11' | 'G12' | 'G13' | 'G14' | 'G15' | 'G16'
  | 'G17' | 'G18' | 'G19' | 'G20' | 'G21' | 'G22';

export interface GCodeDefinition {
  id: GCodeId;
  name: string;
  signature: string;
  igWeight: 20 | 15 | 5;
  surPenalty: 3 | 2 | 1;
  regressionRule: string;
}

export interface LiteralAnchor {
  code: GCodeId;
  file: string;
  line: number;
  snippet: string;
  explanation: string;
}

export interface GrepMatch {
  term: string;
  file: string;
  line: number;
  snippet: string;
}

export interface DependencyAudit {
  name: string;
  version: string;
  kind: 'dependency' | 'devDependency';
  importCount: number;
  status: 'used' | 'unused' | 'deadweight';
}

export interface FileClassification {
  path: string;
  directory: string;
  extension: string;
  lines: number;
  sizeBytes: number;
  category: 'code' | 'ui' | 'config' | 'test' | 'docs';
  codes: GCodeId[];
  ig: number;
  anchors: LiteralAnchor[];
}

export type DecisionType = 'KEEP' | 'REWRITE' | 'DELETE' | 'MERGE';

export interface DecisionRow {
  path: string;
  codes: GCodeId[];
  ig: number;
  decision: DecisionType;
  reason: string;
  replaceWith: string;
  lines: number;
}

export type PromiseStatus = 'CONFIRMADO' | 'PARCIAL' | 'FALSO';

export interface PromiseDiffRow {
  source: 'README' | 'UI';
  claim: string;
  reality: string;
  status: PromiseStatus;
  anchor: string;
}

export interface DemolitionPhase {
  phase: 1 | 2 | 3 | 4 | 5;
  name: string;
  objective: string;
  commands: string[];
  filesTouched: string[];
  exitCriteria: string;
  blocker: string;
}

export interface HardGateCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface ForensicInventory {
  totalFiles: number;
  totalLines: number;
  totalBytes: number;
  byExtension: Array<{ ext: string; files: number; lines: number }>;
  byDirectory: Array<{ dir: string; files: number; lines: number }>;
  ratios: {
    code: number;
    ui: number;
    config: number;
    test: number;
    docs: number;
  };
  dependencies: DependencyAudit[];
  grepCounts: Array<{ term: string; count: number; samples: GrepMatch[] }>;
  subsystems: {
    persistence: string;
    backend: string;
    auth: string;
    engine: string;
    network: string;
    tests: string;
    secrets: string;
    build: string;
  };
  readmePromises: string[];
}

export type VerdictBand =
  | 'casca'
  | 'esqueleto com órgãos'
  | 'ferramenta imatura'
  | 'ferramenta real';

export interface TeardownReport {
  projectName: string;
  mode: TeardownMode;
  analyzedAt: string;
  sur: number;
  verdictBand: VerdictBand;
  verdictSummary: string;
  keepSummary: string;
  recoverableNucleus: string;
  skeletonPaths: string[];
  inventory: ForensicInventory;
  files: FileClassification[];
  anchors: LiteralAnchor[];
  matrix: DecisionRow[];
  promiseDiff: PromiseDiffRow[];
  demolitionPlan: DemolitionPhase[];
  reconstructionPrompt: string;
  hardGates: HardGateCheck[];
  goodFindings: string[];
  markdownArtifact1: string;
  markdownArtifact2: string;
}

// ---------------- FORGE & HARDEN 10/10 TYPES ----------------

export type ForgeMode = 'quick' | 'standard' | 'deep';

export type ForgeArchetypeId =
  | 'recon'
  | 'sast'
  | 'dast'
  | 'fuzzing'
  | 'sca'
  | 'iac'
  | 'patch'
  | 'triagem'
  | 'forense'
  | 'benchmark'
  | 'devsecops';

export interface ForgeGap {
  id: string;
  token: string;
  question: string;
  decision: string;
  rationale: string;
  assumed: boolean;
}

export interface BannedWordFinding {
  banned: string;
  replacement: string;
  count: number;
}

export interface StackEntry {
  layer: string;
  spec: string;
  version: string;
  license: string;
  rationale: string;
}

export interface RuleCatalogEntry {
  id: string;
  detects: string;
  anchorFormat: string;
  cvssScore: number;
  cvssVector: string;
  knownFp: string;
  remediation: string;
  positiveFixture: string;
  negativeFixture: string;
}

export interface ExitCodeEntry {
  code: number;
  meaning: string;
  condition: string;
}

export interface ErrorCatalogEntry {
  code: string;
  exitCode: number;
  message: string;
}

export interface MultimodalChannelRow {
  channel: string;
  input: string;
  output: string;
  model: string;
  fallback: string;
  preprocessing: string;
}

export interface RiskRow {
  risk: string;
  probability: 'Alta' | 'Média' | 'Baixa';
  impact: 'Crítico' | 'Alto' | 'Médio';
  mitigation: string;
}

export interface DomainHoleSection {
  index: number;
  title: string;
  detail: string;
}

export interface HardenInventoryRow {
  section: string;
  status: 'sólida' | 'ocas' | 'ausente';
  note: string;
}

export interface HardenChangeRow {
  section: string;
  action: string;
}

export interface ForgeSpec {
  toolName: string;
  mode: ForgeMode;
  targetIde: string;
  archetypes: [ForgeArchetypeId, ForgeArchetypeId?];
  archetypeLabel: string;
  scoreEstimate: number;
  rawIdeaWithGaps: string;
  gaps: ForgeGap[];
  bannedWordFindings: BannedWordFinding[];
  intent: {
    goal: string;
    pain: string;
    deliverable: string;
    environment: string;
    antiGoals: string;
  };
  mission: string;
  nonObjectives: string[];
  userFlow: string[];
  decisions: Array<{ choice: string; rationale: string; assumed: boolean }>;
  stack: StackEntry[];
  cliFlags: Array<{ flag: string; type: string; defaultVal: string; description: string }>;
  contracts: {
    schemaId: string;
    inputSchema: string;
    outputSchema: string;
    stateSchema: string;
    inputExample: string;
    outputExample: string;
  };
  motorSpec: {
    intermediateStruct: string;
    complexity: string;
    cycleHandling: string;
    steps: string[];
  };
  pipeline: Array<{
    step: number;
    stage: string;
    input: string;
    output: string;
    checkpoint: string;
    rerunnable: boolean;
  }>;
  domainHoles: DomainHoleSection[];
  ruleCatalog: RuleCatalogEntry[];
  evidenceRules: string[];
  legalEnvelope: {
    scope: string;
    safeHarbor: string;
    courtesyLimits: string;
    tos: string;
    dataRetention: string;
    secrets: string;
    attribution: string;
    grayZone: string;
  };
  multimodalMatrix: MultimodalChannelRow[];
  acceptanceCriteria: Array<{
    id: string;
    category: 'analysis' | 'plumbing' | 'failure';
    given: string;
    when: string;
    then: string;
  }>;
  testPlan: {
    fixtures: string[];
    calibrationDataset: string;
    fpBaseline: string;
    mutationCommand: string;
  };
  engineering: {
    ciChecks: string[];
    docsFiles: string[];
    packaging: string;
    exitCodes: ExitCodeEntry[];
    errorCatalog: ErrorCatalogEntry[];
  };
  degradation: Array<{ condition: string; behavior: string }>;
  observability: string[];
  fileTree: string;
  runCommand: string;
  subagentPrompts: Array<{ stage: string; prompt: string }>;
  risks: RiskRow[];
  hardGates: HardGateCheck[];
  hardenInventory?: HardenInventoryRow[];
  hardenChanges?: HardenChangeRow[];
  markdown: string;
}
