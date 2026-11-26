export type SystemMode = 'ACTIVE' | 'SYNCHRONIZING' | 'CONTAINED';

export type ArchonCode = 'A' | 'B' | 'C' | string;

export type ArchonStatus = 'DORMANT' | 'SPAWNING' | 'ACTIVE' | 'RETIRED';

export type PermissionTier = 1 | 2 | 3 | 4 | 5;

export type CameraTargetId =
  | 'overview'
  | 'core'
  | 'archon-A'
  | 'archon-B'
  | 'archon-C';

export type GraphicsQuality = 'auto' | 'high' | 'performance';

export type HudModuleId =
  | 'central'
  | 'archons'
  | 'swarm'
  | 'quantum'
  | 'economics'
  | 'telemetry';

export interface EvolutionLevelMeta {
  level: number;
  title: string;
  minNetProfit: number;
  minAccuracy: number;
}

export const EVOLUTION_LEVELS: EvolutionLevelMeta[] = [
  { level: 1, title: 'INITIAL ARCHONS', minNetProfit: 0, minAccuracy: 0 },
  { level: 2, title: 'ADVANCED ARCHONS', minNetProfit: 250, minAccuracy: 0.55 },
  { level: 3, title: 'STRATEGIC ARCHONS', minNetProfit: 1000, minAccuracy: 0.62 },
  { level: 4, title: 'AUTONOMOUS REVENUE INTELLIGENCE', minNetProfit: 3500, minAccuracy: 0.68 },
  { level: 5, title: 'PREDICTIVE BUSINESS INTELLIGENCE', minNetProfit: 10000, minAccuracy: 0.74 },
  { level: 6, title: 'SWARM DOMINANCE', minNetProfit: 25000, minAccuracy: 0.78 },
  { level: 7, title: 'ARCHON SUPREMACY', minNetProfit: 60000, minAccuracy: 0.82 },
  { level: 8, title: 'DISTRIBUTED INTELLIGENCE', minNetProfit: 150000, minAccuracy: 0.86 },
  { level: 9, title: 'ZEAUA MASTER ARCHON', minNetProfit: 400000, minAccuracy: 0.90 },
];

export interface ArchonRecord {
  id: string;
  code: string;
  slotIndex: 0 | 1 | 2;
  name: string;
  specialization: string;
  status: ArchonStatus;
  level: number;
  generation: number;
  parentId: string | null;
  verifiedRevenue: number;
  operatingExpenses: number;
  investedCapital: number;
  recurringRevenue: number;
  customerCount: number;
  predictionAccuracy: number;
  sustainabilityScore: number;
  scalabilityScore: number;
  activityLevel: number;
  accentHex: string;
  memorySummary: string;
  updatedAt: string;
}

export interface SwarmAgentRecord {
  id: string;
  archonId: string;
  role: string;
  objective: string;
  status: 'QUEUED' | 'DEPLOYED' | 'ANALYZING' | 'COMPLETED' | 'TERMINATED';
  resourceBudget: number;
  progress: number;
  taskOutput: string;
  createdAt: string;
}

export interface QBitCandidate {
  id: string;
  decisionGroupId: string;
  decisionTitle: string;
  archonId: string;
  strategyName: string;
  probabilityWeight: number;
  confidenceScore: number;
  confidenceLow: number;
  confidenceHigh: number;
  expectedOutcome: number;
  riskExposure: number;
  feasibilityScore: number;
  evidence: string;
  collapsed: boolean;
  selected: boolean;
  actualOutcome: number | null;
  accuracyDelta: number | null;
  createdAt: string;
}

export interface OpportunityRecord {
  id: string;
  title: string;
  category: string;
  summary: string;
  initialCapital: number;
  timeToFirstRevenueDays: number;
  marketDemand: number;
  competitiveSaturation: number;
  expectedRevenue: number;
  operatingExpenses: number;
  profitMargin: number;
  scalability: number;
  automationPotential: number;
  legalRisk: number;
  compositeScore: number;
  assignedArchonId: string;
  status: 'DISCOVERED' | 'EVALUATING' | 'DEVELOPING' | 'DEPLOYED' | 'REJECTED';
  sources: Array<{ title: string; uri: string }>;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  archonId: string;
  entryType: 'REVENUE' | 'EXPENSE';
  amount: number;
  recurring: boolean;
  description: string;
  sourceRef: string;
  verified: boolean;
  createdAt: string;
}

export interface KnowledgeMemoryRecord {
  id: string;
  version: number;
  authorArchonId: string;
  category: 'SUCCESS' | 'FAILURE' | 'MARKET_INTEL' | 'LESSON';
  title: string;
  summary: string;
  preservedFromRetired: boolean;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actor: string;
  action: string;
  permissionTier: PermissionTier;
  outcome: 'ALLOWED' | 'BLOCKED' | 'ERROR_CORRECTION';
  detail: string;
  createdAt: string;
}

export interface TournamentRankingEntry {
  archonId: string;
  code: string;
  name: string;
  netProfit: number;
  roic: number;
  recurringRevenue: number;
  sustainabilityScore: number;
  predictionAccuracy: number;
  scalabilityScore: number;
  compositeFitness: number;
  rank: number;
  disposition: 'CHAMPION' | 'ADVANCES' | 'RETIRED';
}

export interface ErrorCorrectionAlert {
  id: string;
  severity: 'WARN' | 'CRITICAL';
  category: 'PREDICTION_DRIFT' | 'NEGATIVE_MARGIN' | 'INTEGRATION_FAULT' | 'RISK_EXPOSURE';
  archonId: string;
  message: string;
  remediation: string;
}

export interface SystemStateSnapshot {
  mode: SystemMode;
  activeThought: string;
  currentTournamentRound: number;
  currentChampionId: string | null;
  approvedPermissionTier: PermissionTier;
  emergencyContained: boolean;
  lastQuantumCollapseAt: string | null;
  lastScanSource: 'GEMINI_SEARCH' | 'MANUAL' | 'INITIAL_SEED' | 'ERROR';
  lastScanError: string | null;
  totalVerifiedRevenue: number;
  totalOperatingExpenses: number;
  totalNetProfit: number;
  activeRevenueSystems: number;
  archons: ArchonRecord[];
  swarmAgents: SwarmAgentRecord[];
  qbits: QBitCandidate[];
  opportunities: OpportunityRecord[];
  ledger: LedgerEntry[];
  knowledgeMemory: KnowledgeMemoryRecord[];
  auditLogs: AuditLogRecord[];
  rankings: TournamentRankingEntry[];
  errorAlerts: ErrorCorrectionAlert[];
}

export interface SystemTelemetryPayload {
  hostname: string;
  platform: string;
  uptimeSeconds: number;
  cpuModel: string;
  cpuCores: number;
  loadAvg1m: number;
  loadAvg5m: number;
  cpuUtilizationPercent: number;
  memoryTotalBytes: number;
  memoryFreeBytes: number;
  processRssBytes: number;
  processHeapUsedBytes: number;
  gpuUtilizationPercent: number | null;
  gpuTelemetryNote: string;
  activeQueueCount: number;
  activeSwarmCount: number;
  timestamp: string;
}
