import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  EVOLUTION_LEVELS,
  type ArchonRecord,
  type AuditLogRecord,
  type KnowledgeMemoryRecord,
  type LedgerEntry,
  type OpportunityRecord,
  type PermissionTier,
  type QBitCandidate,
  type SwarmAgentRecord,
  type SystemMode,
  type SystemStateSnapshot,
} from '../src/engine/types.ts';
import {
  computeNextEvolutionLevel,
  detectErrorAnomalies,
  enforcePermissionTier,
  evaluateSuperpositionAndCollapse,
  rankArchonsForTournament,
  scoreOpportunity10Factor,
} from '../src/engine/zeauaEngine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const DB_PATH = path.join(DATA_DIR, 'zeaua.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS system_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS archons (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    slot_index INTEGER NOT NULL,
    name TEXT NOT NULL,
    specialization TEXT NOT NULL,
    status TEXT NOT NULL,
    level INTEGER NOT NULL,
    generation INTEGER NOT NULL,
    parent_id TEXT,
    verified_revenue REAL NOT NULL,
    operating_expenses REAL NOT NULL,
    invested_capital REAL NOT NULL,
    recurring_revenue REAL NOT NULL,
    customer_count INTEGER NOT NULL,
    prediction_accuracy REAL NOT NULL,
    sustainability_score REAL NOT NULL,
    scalability_score REAL NOT NULL,
    activity_level REAL NOT NULL,
    accent_hex TEXT NOT NULL,
    memory_summary TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS swarm_agents (
    id TEXT PRIMARY KEY,
    archon_id TEXT NOT NULL,
    role TEXT NOT NULL,
    objective TEXT NOT NULL,
    status TEXT NOT NULL,
    resource_budget REAL NOT NULL,
    progress INTEGER NOT NULL,
    task_output TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS qbit_states (
    id TEXT PRIMARY KEY,
    decision_group_id TEXT NOT NULL,
    decision_title TEXT NOT NULL,
    archon_id TEXT NOT NULL,
    strategy_name TEXT NOT NULL,
    probability_weight REAL NOT NULL,
    confidence_score REAL NOT NULL,
    confidence_low REAL NOT NULL,
    confidence_high REAL NOT NULL,
    expected_outcome REAL NOT NULL,
    risk_exposure REAL NOT NULL,
    feasibility_score REAL NOT NULL,
    evidence TEXT NOT NULL,
    collapsed INTEGER NOT NULL,
    selected INTEGER NOT NULL,
    actual_outcome REAL,
    accuracy_delta REAL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS opportunities (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    summary TEXT NOT NULL,
    initial_capital REAL NOT NULL,
    time_to_first_revenue_days INTEGER NOT NULL,
    market_demand REAL NOT NULL,
    competitive_saturation REAL NOT NULL,
    expected_revenue REAL NOT NULL,
    operating_expenses REAL NOT NULL,
    profit_margin REAL NOT NULL,
    scalability REAL NOT NULL,
    automation_potential REAL NOT NULL,
    legal_risk REAL NOT NULL,
    composite_score REAL NOT NULL,
    assigned_archon_id TEXT NOT NULL,
    status TEXT NOT NULL,
    sources_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ledger_entries (
    id TEXT PRIMARY KEY,
    archon_id TEXT NOT NULL,
    entry_type TEXT NOT NULL,
    amount REAL NOT NULL,
    recurring INTEGER NOT NULL,
    description TEXT NOT NULL,
    source_ref TEXT NOT NULL,
    verified INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS knowledge_memory (
    id TEXT PRIMARY KEY,
    version INTEGER NOT NULL,
    author_archon_id TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    preserved_from_retired INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    permission_tier INTEGER NOT NULL,
    outcome TEXT NOT NULL,
    detail TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

function nowIso(): string {
  return new Date().toISOString();
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function getMeta(key: string, fallback: string): string {
  const row = db.prepare('SELECT value FROM system_meta WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

function setMeta(key: string, value: string): void {
  db.prepare(
    'INSERT INTO system_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}

export function appendAuditLog(
  actor: string,
  action: string,
  permissionTier: PermissionTier,
  outcome: AuditLogRecord['outcome'],
  detail: string,
): void {
  db.prepare(
    'INSERT INTO audit_logs (id, actor, action, permission_tier, outcome, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(uid('aud'), actor, action, permissionTier, outcome, detail, nowIso());
}

function seedInitialStateIfEmpty(): void {
  const archonCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM archons').get() as { cnt: number }
  ).cnt;
  if (archonCount > 0) return;

  const ts = nowIso();
  setMeta('mode', 'ACTIVE');
  setMeta(
    'activeThought',
    'Quantum Genesis Core initialized. Awaiting Archon chamber activation and Web Sentinel opportunity sweep.',
  );
  setMeta('currentTournamentRound', '1');
  setMeta('currentChampionId', '');
  setMeta('approvedPermissionTier', '3');
  setMeta('emergencyContained', 'false');
  setMeta('lastQuantumCollapseAt', '');
  setMeta('lastScanSource', 'INITIAL_SEED');
  setMeta('lastScanError', '');

  const insertArchon = db.prepare(`
    INSERT INTO archons (
      id, code, slot_index, name, specialization, status, level, generation, parent_id,
      verified_revenue, operating_expenses, invested_capital, recurring_revenue, customer_count,
      prediction_accuracy, sustainability_score, scalability_score, activity_level,
      accent_hex, memory_summary, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertArchon.run(
    'archon-A',
    'A',
    0,
    'ARCHON A — STRATEGIST',
    'Business Intelligence, Market Arbitrage & Recurring Models',
    'ACTIVE',
    1,
    1,
    null,
    1420,
    310,
    400,
    880,
    14,
    0.78,
    0.84,
    0.86,
    0.72,
    '#FACC15',
    'Initialized market arbitrage & B2B micro-SaaS discovery vectors.',
    ts,
  );
  insertArchon.run(
    'archon-B',
    'B',
    1,
    'ARCHON B — EXECUTOR',
    'Automation Engineering, Digital Products & Revenue Systems',
    'ACTIVE',
    1,
    1,
    null,
    1890,
    420,
    500,
    1150,
    21,
    0.81,
    0.88,
    0.91,
    0.79,
    '#F59E0B',
    'Operating automated webhook billing & API endpoint micro-subscriptions.',
    ts,
  );
  insertArchon.run(
    'archon-C',
    'C',
    2,
    'ARCHON C — PREDICTOR',
    'Predictive Intelligence, Trend Signals & Unconventional Niches',
    'DORMANT',
    1,
    1,
    null,
    640,
    190,
    300,
    390,
    7,
    0.74,
    0.79,
    0.83,
    0.25,
    '#FEF08A',
    'Prepared demand-elasticity priors for emerging AI workflow niches.',
    ts,
  );

  // Seed verified baseline ledger entries matching Archon metrics
  const insertLedger = db.prepare(`
    INSERT INTO ledger_entries (id, archon_id, entry_type, amount, recurring, description, source_ref, verified, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertLedger.run('led-1', 'archon-A', 'REVENUE', 1420, 1, 'B2B Niche Data Feed Retainers', 'STRIPE-INIT-A1', 1, ts);
  insertLedger.run('led-2', 'archon-A', 'EXPENSE', 310, 1, 'Research Indexing Compute', 'INFRA-A1', 1, ts);
  insertLedger.run('led-3', 'archon-B', 'REVENUE', 1890, 1, 'Automated Invoice & Lead Routing API', 'STRIPE-INIT-B1', 1, ts);
  insertLedger.run('led-4', 'archon-B', 'EXPENSE', 420, 1, 'Automation Worker Hosting', 'INFRA-B1', 1, ts);
  insertLedger.run('led-5', 'archon-C', 'REVENUE', 640, 1, 'Early Signal Trend Briefings', 'STRIPE-INIT-C1', 1, ts);
  insertLedger.run('led-6', 'archon-C', 'EXPENSE', 190, 1, 'Signal Scraping Bandwidth', 'INFRA-C1', 1, ts);

  // Seed initial swarm agents
  const insertSwarm = db.prepare(`
    INSERT INTO swarm_agents (id, archon_id, role, objective, status, resource_budget, progress, task_output, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertSwarm.run('swm-1', 'archon-A', 'Market Intelligence Agent', 'Identify underserved B2B workflow niches under $500 startup cap', 'ANALYZING', 120, 68, 'Isolated 3 vertical SaaS gaps in compliance reporting', ts);
  insertSwarm.run('swm-2', 'archon-A', 'Affiliate Discovery Agent', 'Audit recurring SaaS partner commissions >= 30%', 'DEPLOYED', 80, 45, 'Shortlisted 4 high-LTV developer tool partner programs', ts);
  insertSwarm.run('swm-3', 'archon-B', 'Automation Engineering Agent', 'Deploy zero-touch onboarding & Stripe webhook pipeline', 'DEPLOYED', 160, 82, 'Webhook checkout + license key issuer active', ts);
  insertSwarm.run('swm-4', 'archon-B', 'Revenue Optimization Agent', 'Test tiered usage pricing elasticity on API endpoints', 'ANALYZING', 110, 55, 'Pro tier conversion +14.2% over starter tier', ts);

  // Seed initial opportunities scored via 10-factor engine
  const seedOpps = [
    {
      id: 'opp-1',
      title: 'Automated Compliance Diff API for Fintech Startups',
      category: 'API Products',
      summary: 'Lightweight REST monitor tracking regulatory changelog diffs with automated Slack/email webhook alerts.',
      initialCapital: 120,
      timeToFirstRevenueDays: 10,
      marketDemand: 86,
      competitiveSaturation: 28,
      expectedRevenue: 3400,
      operatingExpenses: 340,
      scalability: 92,
      automationPotential: 95,
      legalRisk: 14,
      assignedArchonId: 'archon-B',
      status: 'DEPLOYED',
    },
    {
      id: 'opp-2',
      title: 'Vertical B2B Procurement Intelligence Briefs',
      category: 'Subscription Services',
      summary: 'Curated supplier pricing & lead-time anomaly intelligence for regional hardware assemblers.',
      initialCapital: 90,
      timeToFirstRevenueDays: 14,
      marketDemand: 81,
      competitiveSaturation: 22,
      expectedRevenue: 2600,
      operatingExpenses: 290,
      scalability: 84,
      automationPotential: 86,
      legalRisk: 10,
      assignedArchonId: 'archon-A',
      status: 'DEVELOPING',
    },
    {
      id: 'opp-3',
      title: 'Micro-SaaS Shopify Return-Fraud Signal Scorer',
      category: 'Automated Web Applications',
      summary: 'Low-latency order anomaly scoring widget reducing repeat return abuse for boutique merchants.',
      initialCapital: 220,
      timeToFirstRevenueDays: 18,
      marketDemand: 89,
      competitiveSaturation: 42,
      expectedRevenue: 4100,
      operatingExpenses: 620,
      scalability: 90,
      automationPotential: 91,
      legalRisk: 18,
      assignedArchonId: 'archon-C',
      status: 'EVALUATING',
    },
  ];

  const insertOpp = db.prepare(`
    INSERT INTO opportunities (
      id, title, category, summary, initial_capital, time_to_first_revenue_days,
      market_demand, competitive_saturation, expected_revenue, operating_expenses,
      profit_margin, scalability, automation_potential, legal_risk, composite_score,
      assigned_archon_id, status, sources_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const o of seedOpps) {
    const scored = scoreOpportunity10Factor(o);
    insertOpp.run(
      o.id,
      o.title,
      o.category,
      o.summary,
      o.initialCapital,
      o.timeToFirstRevenueDays,
      o.marketDemand,
      o.competitiveSaturation,
      o.expectedRevenue,
      o.operatingExpenses,
      scored.profitMargin,
      o.scalability,
      o.automationPotential,
      o.legalRisk,
      scored.compositeScore,
      o.assignedArchonId,
      o.status,
      '[]',
      ts,
    );
  }

  // Seed active Quantum Q-Bit superposition candidates
  const insertQBit = db.prepare(`
    INSERT INTO qbit_states (
      id, decision_group_id, decision_title, archon_id, strategy_name,
      probability_weight, confidence_score, confidence_low, confidence_high,
      expected_outcome, risk_exposure, feasibility_score, evidence,
      collapsed, selected, actual_outcome, accuracy_delta, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertQBit.run(
    'qbit-1',
    'dg-genesis-1',
    'Primary Capital Allocation Vector',
    'archon-B',
    'API Subscription + Zero-Touch Webhook Billing',
    0.46,
    0.84,
    1850,
    3650,
    2980,
    0.16,
    0.92,
    '90% gross margin, 10-day time-to-revenue, proven B2B retention.',
    0,
    0,
    null,
    null,
    ts,
  );
  insertQBit.run(
    'qbit-2',
    'dg-genesis-1',
    'Primary Capital Allocation Vector',
    'archon-A',
    'Recurring B2B Intelligence Retainers',
    0.34,
    0.79,
    1400,
    2900,
    2310,
    0.21,
    0.86,
    'Low capital barrier ($90), underserved vertical demand.',
    0,
    0,
    null,
    null,
    ts,
  );
  insertQBit.run(
    'qbit-3',
    'dg-genesis-1',
    'Primary Capital Allocation Vector',
    'archon-C',
    'Predictive Return-Fraud Micro-Widget',
    0.20,
    0.71,
    950,
    3900,
    2450,
    0.38,
    0.76,
    'Higher upside variance but longer merchant integration cycle.',
    0,
    0,
    null,
    null,
    ts,
  );

  // Seed shared evolutionary memory
  const insertMemory = db.prepare(`
    INSERT INTO knowledge_memory (id, version, author_archon_id, category, title, summary, preserved_from_retired, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertMemory.run(
    'mem-1',
    1,
    'archon-B',
    'SUCCESS',
    'Zero-Touch Webhook Licensing Outperforms Manual Onboarding',
    'Automated API key provisioning cut customer time-to-value under 4 minutes and lifted recurring conversion.',
    0,
    ts,
  );
  insertMemory.run(
    'mem-2',
    1,
    'archon-A',
    'MARKET_INTEL',
    'Compliance & Procurement Diff Feeds Show Low Saturation',
    'Narrow vertical regulatory trackers convert faster than horizontal AI wrappers.',
    0,
    ts,
  );

  appendAuditLog(
    'ZEAUA_CORE',
    'INITIALIZE_GENESIS_CHAMBER',
    1,
    'ALLOWED',
    'Quantum Genesis Chamber database seeded with 3 Archons, 4 swarm agents, and 3 superposition states.',
  );
}

seedInitialStateIfEmpty();

function recalculateArchonLedgerTotals(): void {
  const archons = db.prepare('SELECT id FROM archons').all() as Array<{ id: string }>;
  const updateStmt = db.prepare(`
    UPDATE archons
    SET verified_revenue = ?, operating_expenses = ?, recurring_revenue = ?, updated_at = ?
    WHERE id = ?
  `);

  for (const a of archons) {
    const revRow = db
      .prepare(
        "SELECT COALESCE(SUM(amount), 0) as total, COALESCE(SUM(CASE WHEN recurring = 1 THEN amount ELSE 0 END), 0) as rec FROM ledger_entries WHERE archon_id = ? AND entry_type = 'REVENUE' AND verified = 1",
      )
      .get(a.id) as { total: number; rec: number };
    const expRow = db
      .prepare(
        "SELECT COALESCE(SUM(amount), 0) as total FROM ledger_entries WHERE archon_id = ? AND entry_type = 'EXPENSE' AND verified = 1",
      )
      .get(a.id) as { total: number };
    updateStmt.run(
      Number(revRow.total.toFixed(2)),
      Number(expRow.total.toFixed(2)),
      Number(revRow.rec.toFixed(2)),
      nowIso(),
      a.id,
    );
  }
}

export function getSystemSnapshot(): SystemStateSnapshot {
  recalculateArchonLedgerTotals();

  const archonRows = db
    .prepare('SELECT * FROM archons ORDER BY slot_index ASC, generation DESC')
    .all() as Array<Record<string, unknown>>;

  const archons: ArchonRecord[] = archonRows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    slotIndex: Number(r.slot_index) as 0 | 1 | 2,
    name: String(r.name),
    specialization: String(r.specialization),
    status: String(r.status) as ArchonRecord['status'],
    level: Number(r.level),
    generation: Number(r.generation),
    parentId: r.parent_id ? String(r.parent_id) : null,
    verifiedRevenue: Number(r.verified_revenue),
    operatingExpenses: Number(r.operating_expenses),
    investedCapital: Number(r.invested_capital),
    recurringRevenue: Number(r.recurring_revenue),
    customerCount: Number(r.customer_count),
    predictionAccuracy: Number(r.prediction_accuracy),
    sustainabilityScore: Number(r.sustainability_score),
    scalabilityScore: Number(r.scalability_score),
    activityLevel: Number(r.activity_level),
    accentHex: String(r.accent_hex),
    memorySummary: String(r.memory_summary),
    updatedAt: String(r.updated_at),
  }));

  const swarmRows = db
    .prepare('SELECT * FROM swarm_agents ORDER BY created_at DESC LIMIT 120')
    .all() as Array<Record<string, unknown>>;
  const swarmAgents: SwarmAgentRecord[] = swarmRows.map((r) => ({
    id: String(r.id),
    archonId: String(r.archon_id),
    role: String(r.role),
    objective: String(r.objective),
    status: String(r.status) as SwarmAgentRecord['status'],
    resourceBudget: Number(r.resource_budget),
    progress: Number(r.progress),
    taskOutput: String(r.task_output),
    createdAt: String(r.created_at),
  }));

  const qbitRows = db
    .prepare('SELECT * FROM qbit_states ORDER BY created_at DESC LIMIT 30')
    .all() as Array<Record<string, unknown>>;
  const qbits: QBitCandidate[] = qbitRows.map((r) => ({
    id: String(r.id),
    decisionGroupId: String(r.decision_group_id),
    decisionTitle: String(r.decision_title),
    archonId: String(r.archon_id),
    strategyName: String(r.strategy_name),
    probabilityWeight: Number(r.probability_weight),
    confidenceScore: Number(r.confidence_score),
    confidenceLow: Number(r.confidence_low),
    confidenceHigh: Number(r.confidence_high),
    expectedOutcome: Number(r.expected_outcome),
    riskExposure: Number(r.risk_exposure),
    feasibilityScore: Number(r.feasibility_score),
    evidence: String(r.evidence),
    collapsed: Boolean(r.collapsed),
    selected: Boolean(r.selected),
    actualOutcome: r.actual_outcome === null ? null : Number(r.actual_outcome),
    accuracyDelta: r.accuracy_delta === null ? null : Number(r.accuracy_delta),
    createdAt: String(r.created_at),
  }));

  const oppRows = db
    .prepare('SELECT * FROM opportunities ORDER BY composite_score DESC LIMIT 40')
    .all() as Array<Record<string, unknown>>;
  const opportunities: OpportunityRecord[] = oppRows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    category: String(r.category),
    summary: String(r.summary),
    initialCapital: Number(r.initial_capital),
    timeToFirstRevenueDays: Number(r.time_to_first_revenue_days),
    marketDemand: Number(r.market_demand),
    competitiveSaturation: Number(r.competitive_saturation),
    expectedRevenue: Number(r.expected_revenue),
    operatingExpenses: Number(r.operating_expenses),
    profitMargin: Number(r.profit_margin),
    scalability: Number(r.scalability),
    automationPotential: Number(r.automation_potential),
    legalRisk: Number(r.legal_risk),
    compositeScore: Number(r.composite_score),
    assignedArchonId: String(r.assigned_archon_id),
    status: String(r.status) as OpportunityRecord['status'],
    sources: JSON.parse(String(r.sources_json || '[]')),
    createdAt: String(r.created_at),
  }));

  const ledgerRows = db
    .prepare('SELECT * FROM ledger_entries ORDER BY created_at DESC LIMIT 50')
    .all() as Array<Record<string, unknown>>;
  const ledger: LedgerEntry[] = ledgerRows.map((r) => ({
    id: String(r.id),
    archonId: String(r.archon_id),
    entryType: String(r.entry_type) as LedgerEntry['entryType'],
    amount: Number(r.amount),
    recurring: Boolean(r.recurring),
    description: String(r.description),
    sourceRef: String(r.source_ref),
    verified: Boolean(r.verified),
    createdAt: String(r.created_at),
  }));

  const memRows = db
    .prepare('SELECT * FROM knowledge_memory ORDER BY created_at DESC LIMIT 40')
    .all() as Array<Record<string, unknown>>;
  const knowledgeMemory: KnowledgeMemoryRecord[] = memRows.map((r) => ({
    id: String(r.id),
    version: Number(r.version),
    authorArchonId: String(r.author_archon_id),
    category: String(r.category) as KnowledgeMemoryRecord['category'],
    title: String(r.title),
    summary: String(r.summary),
    preservedFromRetired: Boolean(r.preserved_from_retired),
    createdAt: String(r.created_at),
  }));

  const auditRows = db
    .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50')
    .all() as Array<Record<string, unknown>>;
  const auditLogs: AuditLogRecord[] = auditRows.map((r) => ({
    id: String(r.id),
    actor: String(r.actor),
    action: String(r.action),
    permissionTier: Number(r.permission_tier) as PermissionTier,
    outcome: String(r.outcome) as AuditLogRecord['outcome'],
    detail: String(r.detail),
    createdAt: String(r.created_at),
  }));

  const rankings = rankArchonsForTournament(archons);
  const errorAlerts = detectErrorAnomalies(archons, qbits, opportunities);

  const totalVerifiedRevenue = Number(
    archons.reduce((s, a) => s + a.verifiedRevenue, 0).toFixed(2),
  );
  const totalOperatingExpenses = Number(
    archons.reduce((s, a) => s + a.operatingExpenses, 0).toFixed(2),
  );
  const totalNetProfit = Number((totalVerifiedRevenue - totalOperatingExpenses).toFixed(2));
  const activeRevenueSystems = opportunities.filter((o) => o.status === 'DEPLOYED').length;

  return {
    mode: getMeta('mode', 'ACTIVE') as SystemMode,
    activeThought: getMeta('activeThought', ''),
    currentTournamentRound: Number(getMeta('currentTournamentRound', '1')),
    currentChampionId: getMeta('currentChampionId', '') || null,
    approvedPermissionTier: Number(getMeta('approvedPermissionTier', '3')) as PermissionTier,
    emergencyContained: getMeta('emergencyContained', 'false') === 'true',
    lastQuantumCollapseAt: getMeta('lastQuantumCollapseAt', '') || null,
    lastScanSource: getMeta('lastScanSource', 'INITIAL_SEED') as SystemStateSnapshot['lastScanSource'],
    lastScanError: getMeta('lastScanError', '') || null,
    totalVerifiedRevenue,
    totalOperatingExpenses,
    totalNetProfit,
    activeRevenueSystems,
    archons,
    swarmAgents,
    qbits,
    opportunities,
    ledger,
    knowledgeMemory,
    auditLogs,
    rankings,
    errorAlerts,
  };
}

function assertAuthorized(requiredTier: PermissionTier, actionName: string): void {
  const emergencyContained = getMeta('emergencyContained', 'false') === 'true';
  const approvedTier = Number(getMeta('approvedPermissionTier', '3')) as PermissionTier;
  const check = enforcePermissionTier({
    requiredTier,
    approvedTier,
    emergencyContained,
    actionName,
  });
  if (!check.allowed) {
    appendAuditLog('ZEAUA_GUARD', actionName, requiredTier, 'BLOCKED', check.reason);
    throw new Error(check.reason);
  }
}

export function spawnArchon(archonId: string): SystemStateSnapshot {
  assertAuthorized(2, `SPAWN_${archonId}`);
  const existing = db.prepare('SELECT * FROM archons WHERE id = ?').get(archonId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    throw new Error(`Archon ${archonId} not found.`);
  }
  const ts = nowIso();
  db.prepare(
    "UPDATE archons SET status = 'ACTIVE', activity_level = 0.92, updated_at = ? WHERE id = ?",
  ).run(ts, archonId);

  setMeta(
    'activeThought',
    `Genesis Core transferred neural lattice energy to ${String(existing.name)}. Archon synchronization pulse verified.`,
  );
  appendAuditLog(
    archonId,
    'SPAWN_ARCHON',
    2,
    'ALLOWED',
    `${String(existing.name)} activated inside Chamber ${Number(existing.slot_index) + 1}.`,
  );
  return getSystemSnapshot();
}

export function retireArchon(archonId: string): SystemStateSnapshot {
  assertAuthorized(3, `RETIRE_${archonId}`);
  const existing = db.prepare('SELECT * FROM archons WHERE id = ?').get(archonId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) throw new Error(`Archon ${archonId} not found.`);

  const ts = nowIso();
  db.prepare(
    "UPDATE archons SET status = 'RETIRED', activity_level = 0, updated_at = ? WHERE id = ?",
  ).run(ts, archonId);
  db.prepare(
    "UPDATE swarm_agents SET status = 'TERMINATED' WHERE archon_id = ? AND status != 'COMPLETED'",
  ).run(archonId);

  // Preserve knowledge before releasing compute resources
  db.prepare(
    'INSERT INTO knowledge_memory (id, version, author_archon_id, category, title, summary, preserved_from_retired, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    uid('mem'),
    1,
    archonId,
    'LESSON',
    `Preserved Intel from Retired ${String(existing.name)}`,
    String(existing.memory_summary),
    1,
    ts,
  );

  setMeta(
    'activeThought',
    `${String(existing.name)} retired safely. Historical strategies preserved in Shared Knowledge Memory.`,
  );
  appendAuditLog(
    archonId,
    'RETIRE_ARCHON',
    3,
    'ALLOWED',
    `Retired ${String(existing.name)} and archived memory to shared repository.`,
  );
  return getSystemSnapshot();
}

const SWARM_ROLE_CATALOG: Record<string, Array<{ role: string; objective: string }>> = {
  A: [
    { role: 'Market Intelligence Agent', objective: 'Discover underserved B2B workflow niches under $300 initial capital' },
    { role: 'Competitor Surveillance Agent', objective: 'Benchmark competitor pricing gaps and churn complaints' },
    { role: 'Partnership Acquisition Agent', objective: 'Identify high-margin SaaS & API distribution partners' },
    { role: 'Affiliate Discovery Agent', objective: 'Audit recurring >=30% commission B2B SaaS programs' },
  ],
  B: [
    { role: 'Automation Engineering Agent', objective: 'Build automated webhook workflows and payment triggers' },
    { role: 'Product Development Agent', objective: 'Assemble minimal viable digital API endpoint product' },
    { role: 'Lead Generation Agent', objective: 'Construct targeted inbound technical lead capture funnels' },
    { role: 'Revenue Optimization Agent', objective: 'Optimize tier pricing and recurring billing conversion' },
  ],
  C: [
    { role: 'Predictive Analytics Agent', objective: 'Model demand elasticity and 30-day revenue confidence intervals' },
    { role: 'Financial Analysis Agent', objective: 'Stress-test operating expense bounds and capital payback periods' },
    { role: 'Marketing Intelligence Agent', objective: 'Detect emerging behavioral shifts before niche saturation' },
    { role: 'Quality Assurance Agent', objective: 'Verify data source integrity and detect prediction drift' },
  ],
};

export function spawnSwarmForArchon(
  archonId?: string,
  customObjective?: string,
  count = 3,
): SystemStateSnapshot {
  assertAuthorized(2, 'SPAWN_SWARM');
  const activeArchons = db
    .prepare("SELECT * FROM archons WHERE status = 'ACTIVE'")
    .all() as Array<Record<string, unknown>>;

  const targets = archonId
    ? activeArchons.filter((a) => String(a.id) === archonId)
    : activeArchons;

  if (targets.length === 0) {
    throw new Error('No active Archon available to host subordinate swarm agents.');
  }

  const ts = nowIso();
  const insertSwarm = db.prepare(`
    INSERT INTO swarm_agents (id, archon_id, role, objective, status, resource_budget, progress, task_output, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let spawned = 0;
  for (const target of targets) {
    const code = String(target.code).charAt(0).toUpperCase();
    const catalog = SWARM_ROLE_CATALOG[code] || SWARM_ROLE_CATALOG.A;
    for (let i = 0; i < Math.min(count, catalog.length); i++) {
      const spec = catalog[Math.floor(Math.random() * catalog.length)];
      insertSwarm.run(
        uid('swm'),
        String(target.id),
        spec.role,
        customObjective?.trim() ? customObjective.trim() : spec.objective,
        'DEPLOYED',
        95 + i * 25,
        15 + Math.floor(Math.random() * 35),
        'Initialized telemetry stream and queued initial evaluation pass.',
        ts,
      );
      spawned += 1;
    }
  }

  setMeta(
    'activeThought',
    `Deployed ${spawned} specialized subordinate swarm agents across ${targets.length} active Archon chamber(s).`,
  );
  appendAuditLog(
    archonId || 'ZEAUA_SWARM',
    'SPAWN_SWARM',
    2,
    'ALLOWED',
    `Allocated ${spawned} swarm agents with bounded resource budgets.`,
  );
  return getSystemSnapshot();
}

export function synchronizeAllAgents(): SystemStateSnapshot {
  assertAuthorized(1, 'SYNCHRONIZE_ALL_AGENTS');
  const ts = nowIso();
  setMeta('mode', 'SYNCHRONIZING');

  // Advance active swarm tasks & cross-pollinate insights
  const deployed = db
    .prepare("SELECT * FROM swarm_agents WHERE status IN ('QUEUED', 'DEPLOYED', 'ANALYZING')")
    .all() as Array<Record<string, unknown>>;

  const updateSwarm = db.prepare(
    'UPDATE swarm_agents SET status = ?, progress = ?, task_output = ? WHERE id = ?',
  );

  for (const s of deployed) {
    const nextProgress = Math.min(100, Number(s.progress) + 28);
    const nextStatus = nextProgress >= 100 ? 'COMPLETED' : 'ANALYZING';
    const nextOutput =
      nextStatus === 'COMPLETED'
        ? 'Completed verification pass and synchronized findings to Shared Intelligence Repository.'
        : `Synchronized cross-agent signal (${nextProgress}% verified).`;
    updateSwarm.run(nextStatus, nextProgress, nextOutput, String(s.id));
  }

  db.prepare(
    'INSERT INTO knowledge_memory (id, version, author_archon_id, category, title, summary, preserved_from_retired, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    uid('mem'),
    1,
    'ZEAUA_CORE',
    'MARKET_INTEL',
    'Entanglement-Inspired Cross-Archon Sync Pulse',
    `Synchronized ${deployed.length} active swarm tasks across Strategist, Executor, and Predictor repositories.`,
    0,
    ts,
  );

  setMeta('mode', 'ACTIVE');
  setMeta(
    'activeThought',
    `Entanglement-inspired synchronization complete across ${deployed.length} active swarm threads. Shared intelligence updated.`,
  );
  appendAuditLog(
    'ZEAUA_CORE',
    'SYNCHRONIZE_ALL_AGENTS',
    1,
    'ALLOWED',
    `Synchronized ${deployed.length} swarm agents and updated shared intelligence memory.`,
  );
  return getSystemSnapshot();
}

export function initiateQuantumCollapse(decisionGroupId?: string): SystemStateSnapshot {
  assertAuthorized(2, 'WAVE_FUNCTION_COLLAPSE');

  const uncollapsed = decisionGroupId
    ? (db
        .prepare('SELECT * FROM qbit_states WHERE decision_group_id = ? AND collapsed = 0')
        .all(decisionGroupId) as Array<Record<string, unknown>>)
    : (db
        .prepare('SELECT * FROM qbit_states WHERE collapsed = 0')
        .all() as Array<Record<string, unknown>>);

  let groupToCollapse: QBitCandidate[];

  if (uncollapsed.length > 0) {
    const targetGroupId = String(uncollapsed[0].decision_group_id);
    groupToCollapse = uncollapsed
      .filter((r) => String(r.decision_group_id) === targetGroupId)
      .map((r) => ({
        id: String(r.id),
        decisionGroupId: String(r.decision_group_id),
        decisionTitle: String(r.decision_title),
        archonId: String(r.archon_id),
        strategyName: String(r.strategy_name),
        probabilityWeight: Number(r.probability_weight),
        confidenceScore: Number(r.confidence_score),
        confidenceLow: Number(r.confidence_low),
        confidenceHigh: Number(r.confidence_high),
        expectedOutcome: Number(r.expected_outcome),
        riskExposure: Number(r.risk_exposure),
        feasibilityScore: Number(r.feasibility_score),
        evidence: String(r.evidence),
        collapsed: false,
        selected: false,
        actualOutcome: null,
        accuracyDelta: null,
        createdAt: String(r.created_at),
      }));
  } else {
    // Generate a fresh superposition decision group from current top opportunities
    const topOpps = db
      .prepare('SELECT * FROM opportunities ORDER BY composite_score DESC LIMIT 3')
      .all() as Array<Record<string, unknown>>;
    if (topOpps.length === 0) {
      throw new Error('No opportunities available for quantum superposition modeling.');
    }
    const newGroupId = uid('dg');
    const ts = nowIso();
    const insertQBit = db.prepare(`
      INSERT INTO qbit_states (
        id, decision_group_id, decision_title, archon_id, strategy_name,
        probability_weight, confidence_score, confidence_low, confidence_high,
        expected_outcome, risk_exposure, feasibility_score, evidence,
        collapsed, selected, actual_outcome, accuracy_delta, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    groupToCollapse = topOpps.map((o, idx) => {
      const expectedNet = Math.max(
        100,
        Number(o.expected_revenue) - Number(o.operating_expenses),
      );
      const confidence = Math.min(0.95, Math.max(0.5, Number(o.composite_score) / 100));
      const risk = Math.min(0.9, Math.max(0.08, Number(o.legal_risk) / 100));
      const candidate: QBitCandidate = {
        id: uid('qbit'),
        decisionGroupId: newGroupId,
        decisionTitle: 'Dynamic Opportunity Superposition Vector',
        archonId: String(o.assigned_archon_id),
        strategyName: String(o.title),
        probabilityWeight: idx === 0 ? 0.5 : idx === 1 ? 0.32 : 0.18,
        confidenceScore: Number(confidence.toFixed(2)),
        confidenceLow: Number((expectedNet * 0.65).toFixed(0)),
        confidenceHigh: Number((expectedNet * 1.25).toFixed(0)),
        expectedOutcome: Number(expectedNet.toFixed(2)),
        riskExposure: Number(risk.toFixed(2)),
        feasibilityScore: Number((Number(o.automation_potential) / 100).toFixed(2)),
        evidence: `10-Factor Score ${Number(o.composite_score)}/100 · Margin ${Number(o.profit_margin)}% · ${Number(o.time_to_first_revenue_days)}d payback.`,
        collapsed: false,
        selected: false,
        actualOutcome: null,
        accuracyDelta: null,
        createdAt: ts,
      };
      insertQBit.run(
        candidate.id,
        candidate.decisionGroupId,
        candidate.decisionTitle,
        candidate.archonId,
        candidate.strategyName,
        candidate.probabilityWeight,
        candidate.confidenceScore,
        candidate.confidenceLow,
        candidate.confidenceHigh,
        candidate.expectedOutcome,
        candidate.riskExposure,
        candidate.feasibilityScore,
        candidate.evidence,
        0,
        0,
        null,
        null,
        ts,
      );
      return candidate;
    });
  }

  const result = evaluateSuperpositionAndCollapse(groupToCollapse);
  const ts = nowIso();

  db.prepare('UPDATE qbit_states SET collapsed = 1, selected = 0 WHERE decision_group_id = ?').run(
    result.selected.decisionGroupId,
  );
  db.prepare('UPDATE qbit_states SET collapsed = 1, selected = 1 WHERE id = ?').run(
    result.selected.id,
  );

  // Move matching opportunity to DEVELOPING
  db.prepare(
    "UPDATE opportunities SET status = 'DEVELOPING' WHERE title = ? AND status IN ('DISCOVERED', 'EVALUATING')",
  ).run(result.selected.strategyName);

  setMeta('lastQuantumCollapseAt', ts);
  setMeta(
    'activeThought',
    `Wave Function Collapsed onto "${result.selected.strategyName}" (${(result.selected.confidenceScore * 100).toFixed(0)}% confidence, expected net $${result.selected.expectedOutcome}). Rejected ${result.rejected.length} competing states.`,
  );

  appendAuditLog(
    result.selected.archonId,
    'WAVE_FUNCTION_COLLAPSE',
    2,
    'ALLOWED',
    `Collapsed group ${result.selected.decisionGroupId} to "${result.selected.strategyName}".`,
  );

  return getSystemSnapshot();
}

export function recordVerifiedLedgerTransaction(input: {
  archonId: string;
  entryType: 'REVENUE' | 'EXPENSE';
  amount: number;
  recurring: boolean;
  description: string;
  sourceRef: string;
}): SystemStateSnapshot {
  assertAuthorized(4, 'RECORD_VERIFIED_LEDGER');
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Transaction amount must be a positive number.');
  }
  const archon = db.prepare('SELECT id, name FROM archons WHERE id = ?').get(input.archonId) as
    | { id: string; name: string }
    | undefined;
  if (!archon) {
    throw new Error(`Archon ${input.archonId} not found.`);
  }

  db.prepare(
    'INSERT INTO ledger_entries (id, archon_id, entry_type, amount, recurring, description, source_ref, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    uid('led'),
    input.archonId,
    input.entryType,
    Number(input.amount.toFixed(2)),
    input.recurring ? 1 : 0,
    input.description.trim(),
    input.sourceRef.trim(),
    1,
    nowIso(),
  );

  recalculateArchonLedgerTotals();
  setMeta(
    'activeThought',
    `Verified ${input.entryType.toLowerCase()} record ($${input.amount.toFixed(2)}) posted to ${archon.name} ledger (${input.sourceRef}).`,
  );
  appendAuditLog(
    input.archonId,
    'RECORD_VERIFIED_LEDGER',
    4,
    'ALLOWED',
    `${input.entryType} $${input.amount.toFixed(2)} — ${input.description} [${input.sourceRef}]`,
  );
  return getSystemSnapshot();
}

export function runCompetitionEvaluation(): SystemStateSnapshot {
  assertAuthorized(2, 'INITIATE_COMPETITION');
  const snapshot = getSystemSnapshot();
  const rankings = snapshot.rankings;
  if (rankings.length === 0) {
    throw new Error('No non-retired Archons available to evaluate.');
  }

  const champion = rankings[0];
  setMeta('currentChampionId', champion.archonId);
  setMeta(
    'activeThought',
    `Tournament Round ${snapshot.currentTournamentRound} evaluated by Verified Net Profit -> ROIC -> Recurring Revenue. Leader: ${champion.name} ($${champion.netProfit.toFixed(2)} net profit).`,
  );
  appendAuditLog(
    'ZEAUA_TOURNAMENT',
    'EVALUATE_COMPETITION',
    2,
    'ALLOWED',
    `Round ${snapshot.currentTournamentRound} leader: ${champion.name} (Net: $${champion.netProfit.toFixed(2)}, ROIC: ${(champion.roic * 100).toFixed(1)}%).`,
  );
  return getSystemSnapshot();
}

export function evolveChampionAndClone(): SystemStateSnapshot {
  assertAuthorized(3, 'EVOLVE_CHAMPION');
  const snapshot = getSystemSnapshot();
  const rankings = snapshot.rankings;
  if (rankings.length < 2) {
    throw new Error('At least 2 active Archons are required for evolutionary selection.');
  }

  const championRank = rankings[0];
  const champion = snapshot.archons.find((a) => a.id === championRank.archonId)!;
  const loserRank = rankings.length >= 3 ? rankings[rankings.length - 1] : null;
  const ts = nowIso();

  // Promote Champion level based on measured performance
  const nextLevel = Math.max(
    champion.level + 1 <= 9 ? champion.level + 1 : 9,
    computeNextEvolutionLevel(
      champion.level,
      championRank.netProfit,
      champion.predictionAccuracy,
      EVOLUTION_LEVELS,
    ),
  );
  const nextGen = champion.generation + 1;

  db.prepare('UPDATE archons SET level = ?, updated_at = ? WHERE id = ?').run(
    nextLevel,
    ts,
    champion.id,
  );

  // Preserve & retire lowest-ranked Archon if >= 3 contenders
  if (loserRank && loserRank.archonId !== champion.id) {
    const loser = snapshot.archons.find((a) => a.id === loserRank.archonId);
    if (loser) {
      // Preserve useful knowledge before cloning champion into that slot
      db.prepare(
        'INSERT INTO knowledge_memory (id, version, author_archon_id, category, title, summary, preserved_from_retired, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        uid('mem'),
        snapshot.currentTournamentRound,
        loser.id,
        'LESSON',
        `Round ${snapshot.currentTournamentRound} Retired Archon Intelligence (${loser.code})`,
        `Preserved before replacement: ${loser.memorySummary} | Net Profit: $${loserRank.netProfit.toFixed(2)}`,
        1,
        ts,
      );

      // Clone champion lineage into a new independent challenger occupying the freed chamber slot
      const cloneCode = `${champion.code}${nextGen}`;
      const cloneName = `ARCHON ${cloneCode} — EVOLVED CHALLENGER`;
      db.prepare(
        `UPDATE archons SET
          code = ?, name = ?, specialization = ?, status = 'ACTIVE',
          level = ?, generation = ?, parent_id = ?,
          invested_capital = ?, prediction_accuracy = ?, sustainability_score = ?,
          scalability_score = ?, activity_level = 0.85,
          memory_summary = ?, updated_at = ?
        WHERE id = ?`,
      ).run(
        cloneCode,
        cloneName,
        `Evolved ${champion.specialization}`,
        nextLevel,
        nextGen,
        champion.id,
        350,
        Math.min(0.96, Number((champion.predictionAccuracy + 0.02).toFixed(2))),
        Math.min(0.96, Number((champion.sustainabilityScore + 0.02).toFixed(2))),
        Math.min(0.98, Number((champion.scalabilityScore + 0.02).toFixed(2))),
        `Cloned from ${champion.name} (Gen ${champion.generation}) with independent strategy directive.`,
        ts,
        loser.id,
      );
    }
  }

  // Record champion victory in Shared Knowledge Memory
  db.prepare(
    'INSERT INTO knowledge_memory (id, version, author_archon_id, category, title, summary, preserved_from_retired, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    uid('mem'),
    snapshot.currentTournamentRound,
    champion.id,
    'SUCCESS',
    `Round ${snapshot.currentTournamentRound} Champion: ${champion.name} -> Level ${nextLevel}`,
    `Verified Net Profit $${championRank.netProfit.toFixed(2)}, ROIC ${(championRank.roic * 100).toFixed(1)}%, Recurring $${championRank.recurringRevenue.toFixed(2)}.`,
    0,
    ts,
  );

  const nextRound = snapshot.currentTournamentRound + 1;
  setMeta('currentTournamentRound', String(nextRound));
  setMeta('currentChampionId', champion.id);
  setMeta(
    'activeThought',
    `Evolutionary Cycle Complete: ${champion.name} advanced to Level ${nextLevel} and cloned next-generation challenger for Round ${nextRound}.`,
  );

  appendAuditLog(
    champion.id,
    'EVOLVE_CHAMPION',
    3,
    'ALLOWED',
    `Promoted ${champion.name} to Level ${nextLevel}; Round ${nextRound} initiated.`,
  );
  return getSystemSnapshot();
}

export function toggleEmergencyContainment(engage: boolean): SystemStateSnapshot {
  const ts = nowIso();
  if (engage) {
    setMeta('emergencyContained', 'true');
    setMeta('mode', 'CONTAINED');
    db.prepare(
      "UPDATE swarm_agents SET status = 'TERMINATED' WHERE status IN ('QUEUED', 'DEPLOYED', 'ANALYZING')",
    ).run();
    db.prepare("UPDATE archons SET activity_level = 0.05, updated_at = ?").run(ts);
    setMeta(
      'activeThought',
      'EMERGENCY CONTAINMENT ENGAGED. All autonomous executions halted and permission tier locked.',
    );
    appendAuditLog(
      'OPERATOR',
      'EMERGENCY_CONTAINMENT_ENGAGED',
      1,
      'ALLOWED',
      'Emergency STOP activated; active swarm tasks halted.',
    );
  } else {
    setMeta('emergencyContained', 'false');
    setMeta('mode', 'ACTIVE');
    db.prepare("UPDATE archons SET activity_level = 0.65, updated_at = ? WHERE status = 'ACTIVE'").run(
      ts,
    );
    setMeta(
      'activeThought',
      'Emergency Containment lifted by operator. Genesis Core returning to nominal active cadence.',
    );
    appendAuditLog(
      'OPERATOR',
      'EMERGENCY_CONTAINMENT_RELEASED',
      1,
      'ALLOWED',
      'System restored to ACTIVE state.',
    );
  }
  return getSystemSnapshot();
}

export function setApprovedPermissionTier(tier: PermissionTier): SystemStateSnapshot {
  setMeta('approvedPermissionTier', String(tier));
  appendAuditLog(
    'OPERATOR',
    'SET_PERMISSION_TIER',
    tier,
    'ALLOWED',
    `Operator set approved execution ceiling to Tier ${tier}.`,
  );
  return getSystemSnapshot();
}

export function saveDiscoveredOpportunities(
  items: Array<{
    title: string;
    category: string;
    summary: string;
    initialCapital: number;
    timeToFirstRevenueDays: number;
    marketDemand: number;
    competitiveSaturation: number;
    expectedRevenue: number;
    operatingExpenses: number;
    scalability: number;
    automationPotential: number;
    legalRisk: number;
    assignedArchonId: string;
    sources: Array<{ title: string; uri: string }>;
  }>,
  sourceTag: 'GEMINI_SEARCH' | 'MANUAL',
): SystemStateSnapshot {
  const ts = nowIso();
  const insertOpp = db.prepare(`
    INSERT INTO opportunities (
      id, title, category, summary, initial_capital, time_to_first_revenue_days,
      market_demand, competitive_saturation, expected_revenue, operating_expenses,
      profit_margin, scalability, automation_potential, legal_risk, composite_score,
      assigned_archon_id, status, sources_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of items) {
    const scored = scoreOpportunity10Factor(item);
    insertOpp.run(
      uid('opp'),
      item.title,
      item.category,
      item.summary,
      item.initialCapital,
      item.timeToFirstRevenueDays,
      item.marketDemand,
      item.competitiveSaturation,
      item.expectedRevenue,
      item.operatingExpenses,
      scored.profitMargin,
      item.scalability,
      item.automationPotential,
      item.legalRisk,
      scored.compositeScore,
      item.assignedArchonId,
      'DISCOVERED',
      JSON.stringify(item.sources || []),
      ts,
    );
  }

  setMeta('lastScanSource', sourceTag);
  setMeta('lastScanError', '');
  setMeta(
    'activeThought',
    `Web Sentinel indexed ${items.length} new opportunity candidate(s) via ${sourceTag === 'GEMINI_SEARCH' ? 'Gemini Google Search Grounding' : 'Manual Intake'}.`,
  );
  appendAuditLog(
    'WEB_SENTINEL',
    'OPPORTUNITY_DISCOVERY_SCAN',
    1,
    'ALLOWED',
    `Scored and persisted ${items.length} opportunities (${sourceTag}).`,
  );

  return getSystemSnapshot();
}

export function recordScanFailure(errorMessage: string): void {
  setMeta('lastScanSource', 'ERROR');
  setMeta('lastScanError', errorMessage);
  appendAuditLog('WEB_SENTINEL', 'OPPORTUNITY_DISCOVERY_SCAN', 1, 'ERROR_CORRECTION', errorMessage);
}
