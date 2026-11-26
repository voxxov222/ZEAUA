import test from 'node:test';
import assert from 'node:assert/strict';
import {
  scoreOpportunity10Factor,
  evaluateSuperpositionAndCollapse,
  rankArchonsForTournament,
  detectErrorAnomalies,
  enforcePermissionTier,
} from './zeauaEngine';
import type { ArchonRecord, QBitCandidate } from './types';

test('scoreOpportunity10Factor favors low-capital, fast, automated, high-margin opportunities', () => {
  const strong = scoreOpportunity10Factor({
    initialCapital: 150,
    timeToFirstRevenueDays: 7,
    marketDemand: 88,
    competitiveSaturation: 25,
    expectedRevenue: 3200,
    operatingExpenses: 400,
    scalability: 90,
    automationPotential: 94,
    legalRisk: 10,
  });

  const weak = scoreOpportunity10Factor({
    initialCapital: 9500,
    timeToFirstRevenueDays: 80,
    marketDemand: 35,
    competitiveSaturation: 85,
    expectedRevenue: 1000,
    operatingExpenses: 950,
    scalability: 25,
    automationPotential: 20,
    legalRisk: 75,
  });

  assert.ok(strong.compositeScore > 75);
  assert.ok(strong.profitMargin > 80);
  assert.ok(strong.compositeScore > weak.compositeScore);
});

test('evaluateSuperpositionAndCollapse selects highest risk-adjusted utility strategy', () => {
  const base: Omit<
    QBitCandidate,
    'id' | 'strategyName' | 'probabilityWeight' | 'confidenceScore' | 'expectedOutcome' | 'riskExposure' | 'feasibilityScore'
  > = {
    decisionGroupId: 'dec-1',
    decisionTitle: 'Q1 Automation Launch',
    archonId: 'archon-B',
    confidenceLow: 400,
    confidenceHigh: 1200,
    evidence: 'Verified B2B demand',
    collapsed: false,
    selected: false,
    actualOutcome: null,
    accuracyDelta: null,
    createdAt: '2026-11-26T00:00:00Z',
  };

  const candidates: QBitCandidate[] = [
    {
      ...base,
      id: 'q1',
      strategyName: 'High-Risk Viral Speculation',
      probabilityWeight: 0.25,
      confidenceScore: 0.35,
      expectedOutcome: 4000,
      riskExposure: 0.85,
      feasibilityScore: 0.5,
    },
    {
      ...base,
      id: 'q2',
      strategyName: 'Micro-SaaS Automated API',
      probabilityWeight: 0.55,
      confidenceScore: 0.85,
      expectedOutcome: 2400,
      riskExposure: 0.15,
      feasibilityScore: 0.9,
    },
  ];

  const result = evaluateSuperpositionAndCollapse(candidates);
  assert.equal(result.selected.id, 'q2');
  assert.equal(result.rejected.length, 1);
  assert.equal(result.rejected[0].id, 'q1');
});

test('rankArchonsForTournament ensures profitable Archon beats high-revenue net-loss Archon', () => {
  const makeArchon = (
    id: string,
    code: string,
    rev: number,
    exp: number,
    rec: number,
  ): ArchonRecord => ({
    id,
    code,
    slotIndex: 0,
    name: `Archon ${code}`,
    specialization: 'Test',
    status: 'ACTIVE',
    level: 1,
    generation: 1,
    parentId: null,
    verifiedRevenue: rev,
    operatingExpenses: exp,
    investedCapital: 500,
    recurringRevenue: rec,
    customerCount: 10,
    predictionAccuracy: 0.8,
    sustainabilityScore: 0.8,
    scalabilityScore: 0.8,
    activityLevel: 0.7,
    accentHex: '#FACC15',
    memorySummary: '',
    updatedAt: '2026-11-26T00:00:00Z',
  });

  // Archon A: $10,000 revenue but $12,000 expenses (-$2,000 net loss)
  const gambler = makeArchon('archon-A', 'A', 10000, 12000, 500);
  // Archon B: $3,000 revenue and $400 expenses (+$2,600 net profit)
  const profitable = makeArchon('archon-B', 'B', 3000, 400, 1800);
  // Archon C: $1,200 revenue and $200 expenses (+$1,000 net profit)
  const steady = makeArchon('archon-C', 'C', 1200, 200, 900);

  const rankings = rankArchonsForTournament([gambler, profitable, steady]);
  assert.equal(rankings[0].archonId, 'archon-B');
  assert.equal(rankings[0].disposition, 'CHAMPION');
  assert.equal(rankings[1].archonId, 'archon-C');
  assert.equal(rankings[1].disposition, 'ADVANCES');
  assert.equal(rankings[2].archonId, 'archon-A');
  assert.equal(rankings[2].disposition, 'RETIRED');
});

test('detectErrorAnomalies flags negative net margins and enforcePermissionTier respects containment', () => {
  const lossArchon: ArchonRecord = {
    id: 'archon-A',
    code: 'A',
    slotIndex: 0,
    name: 'Archon A — Strategist',
    specialization: 'Business Intelligence',
    status: 'ACTIVE',
    level: 1,
    generation: 1,
    parentId: null,
    verifiedRevenue: 400,
    operatingExpenses: 950,
    investedCapital: 500,
    recurringRevenue: 100,
    customerCount: 2,
    predictionAccuracy: 0.52,
    sustainabilityScore: 0.5,
    scalabilityScore: 0.7,
    activityLevel: 0.6,
    accentHex: '#FACC15',
    memorySummary: '',
    updatedAt: '2026-11-26T00:00:00Z',
  };

  const alerts = detectErrorAnomalies([lossArchon], [], []);
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].category, 'NEGATIVE_MARGIN');

  const blocked = enforcePermissionTier({
    requiredTier: 2,
    approvedTier: 3,
    emergencyContained: true,
    actionName: 'Spawn Swarm',
  });
  assert.equal(blocked.allowed, false);

  const tierBlocked = enforcePermissionTier({
    requiredTier: 4,
    approvedTier: 3,
    emergencyContained: false,
    actionName: 'Publish External Campaign',
  });
  assert.equal(tierBlocked.allowed, false);
});
