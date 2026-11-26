import type {
  ArchonRecord,
  ErrorCorrectionAlert,
  EVOLUTION_LEVELS,
  OpportunityRecord,
  PermissionTier,
  QBitCandidate,
  TournamentRankingEntry,
} from './types';

export interface OpportunityFactorInput {
  initialCapital: number;
  timeToFirstRevenueDays: number;
  marketDemand: number; // 0 - 100
  competitiveSaturation: number; // 0 - 100 (higher = more saturated)
  expectedRevenue: number; // monthly USD
  operatingExpenses: number; // monthly USD
  scalability: number; // 0 - 100
  automationPotential: number; // 0 - 100
  legalRisk: number; // 0 - 100 (higher = riskier)
}

export interface ScoredOpportunityFactors {
  profitMargin: number; // 0 - 100
  compositeScore: number; // 0 - 100
}

/**
 * Evaluates a candidate business opportunity against all 10 required criteria,
 * prioritizing low initial capital, rapid validation, high automation, and
 * healthy net margins while penalizing saturation and legal risk.
 */
export function scoreOpportunity10Factor(
  input: OpportunityFactorInput,
): ScoredOpportunityFactors {
  const rev = Math.max(0, input.expectedRevenue);
  const exp = Math.max(0, input.operatingExpenses);
  const rawMargin = rev > 0 ? ((rev - exp) / rev) * 100 : 0;
  const profitMargin = Math.max(0, Math.min(100, Number(rawMargin.toFixed(2))));

  // Capital efficiency: $0 -> 100, $10,000+ -> 0
  const capitalScore = Math.max(0, 100 - (Math.max(0, input.initialCapital) / 10000) * 100);
  // Time to first revenue: <= 3 days -> 100, 90+ days -> 0
  const speedScore = Math.max(
    0,
    Math.min(100, 100 - ((Math.max(1, input.timeToFirstRevenueDays) - 3) / 87) * 100),
  );
  const demandScore = Math.max(0, Math.min(100, input.marketDemand));
  const saturationPenalty = Math.max(0, Math.min(100, input.competitiveSaturation));
  const openMarketScore = 100 - saturationPenalty;
  const revenueScaleScore = Math.min(100, (rev / 5000) * 100);
  const expenseEfficiencyScore = Math.max(0, 100 - (exp / Math.max(1, rev)) * 100);
  const scalabilityScore = Math.max(0, Math.min(100, input.scalability));
  const automationScore = Math.max(0, Math.min(100, input.automationPotential));
  const safetyScore = 100 - Math.max(0, Math.min(100, input.legalRisk));

  const weighted =
    capitalScore * 0.12 +
    speedScore * 0.11 +
    demandScore * 0.12 +
    openMarketScore * 0.08 +
    revenueScaleScore * 0.08 +
    expenseEfficiencyScore * 0.06 +
    profitMargin * 0.13 +
    scalabilityScore * 0.1 +
    automationScore * 0.12 +
    safetyScore * 0.08;

  return {
    profitMargin,
    compositeScore: Number(Math.max(0, Math.min(100, weighted)).toFixed(2)),
  };
}

export interface CollapseResult {
  selected: QBitCandidate;
  rejected: QBitCandidate[];
  utilityScores: Record<string, number>;
}

/**
 * Classical Quantum-Inspired Superposition & Wave Function Collapse:
 * Normalizes probability weights across active candidate states in a decision group
 * and collapses to the highest risk-adjusted, evidence-backed utility state.
 */
export function evaluateSuperpositionAndCollapse(
  candidates: QBitCandidate[],
): CollapseResult {
  if (candidates.length === 0) {
    throw new Error('Cannot collapse an empty superposition state set.');
  }

  const totalWeight = candidates.reduce(
    (sum, c) => sum + Math.max(0.01, c.probabilityWeight),
    0,
  );

  const utilityScores: Record<string, number> = {};
  let best = candidates[0];
  let bestUtility = -Infinity;

  for (const candidate of candidates) {
    const normalizedProb = Math.max(0.01, candidate.probabilityWeight) / totalWeight;
    const riskPenalty = 1 - Math.min(0.85, Math.max(0, candidate.riskExposure) * 0.75);
    const utility =
      candidate.expectedOutcome *
      candidate.confidenceScore *
      candidate.feasibilityScore *
      riskPenalty *
      (0.5 + normalizedProb);

    utilityScores[candidate.id] = Number(utility.toFixed(2));
    if (utility > bestUtility) {
      bestUtility = utility;
      best = candidate;
    }
  }

  return {
    selected: best,
    rejected: candidates.filter((c) => c.id !== best.id),
    utilityScores,
  };
}

/**
 * Ranks competing Archons strictly according to the Evolutionary Selection Hierarchy:
 * 1. Verified Net Profit
 * 2. Return on Invested Capital (ROIC)
 * 3. Repeatable Recurring Revenue
 * 4. Sustainability & Reliability
 * 5. Prediction Accuracy
 * 6. Scalability
 * Prevents high-revenue/negative-profit gamblers from defeating profitable Archons.
 */
export function rankArchonsForTournament(
  archons: ArchonRecord[],
): TournamentRankingEntry[] {
  const contenders = archons.filter((a) => a.status !== 'RETIRED');

  const scored = contenders.map((a) => {
    const netProfit = Number((a.verifiedRevenue - a.operatingExpenses).toFixed(2));
    const capitalBase = Math.max(100, a.investedCapital);
    const roic = Number((netProfit / capitalBase).toFixed(4));

    // Lexicographically weighted composite fitness respecting the exact 6-tier hierarchy
    // Net profit sign & magnitude dominate; ROIC & recurring revenue resolve close contests
    const profitSignal = netProfit >= 0 ? Math.log10(netProfit + 10) * 1000 : netProfit * 10;
    const roicSignal = Math.max(-500, Math.min(500, roic * 100));
    const recurringSignal = a.recurringRevenue * 0.25;
    const sustainabilitySignal = a.sustainabilityScore * 50;
    const accuracySignal = a.predictionAccuracy * 30;
    const scalabilitySignal = a.scalabilityScore * 15;

    const compositeFitness = Number(
      (
        profitSignal +
        roicSignal +
        recurringSignal +
        sustainabilitySignal +
        accuracySignal +
        scalabilitySignal
      ).toFixed(2),
    );

    return {
      archonId: a.id,
      code: a.code,
      name: a.name,
      netProfit,
      roic,
      recurringRevenue: a.recurringRevenue,
      sustainabilityScore: a.sustainabilityScore,
      predictionAccuracy: a.predictionAccuracy,
      scalabilityScore: a.scalabilityScore,
      compositeFitness,
      rank: 0,
      disposition: 'ADVANCES' as TournamentRankingEntry['disposition'],
    };
  });

  scored.sort((a, b) => {
    // Hard gate: positive net profit always beats negative net profit
    if (a.netProfit >= 0 && b.netProfit < 0) return -1;
    if (b.netProfit >= 0 && a.netProfit < 0) return 1;
    // Primary comparator: net profit
    if (Math.abs(b.netProfit - a.netProfit) > 1e-6) {
      return b.netProfit - a.netProfit;
    }
    // Secondary: ROIC
    if (Math.abs(b.roic - a.roic) > 1e-6) {
      return b.roic - a.roic;
    }
    // Tertiary: recurring revenue
    if (Math.abs(b.recurringRevenue - a.recurringRevenue) > 1e-6) {
      return b.recurringRevenue - a.recurringRevenue;
    }
    return b.compositeFitness - a.compositeFitness;
  });

  return scored.map((entry, idx) => {
    const rank = idx + 1;
    let disposition: TournamentRankingEntry['disposition'] = 'ADVANCES';
    if (rank === 1) {
      disposition = 'CHAMPION';
    } else if (scored.length >= 3 && rank === scored.length) {
      disposition = 'RETIRED';
    }
    return {
      ...entry,
      rank,
      disposition,
    };
  });
}

/**
 * Continuous Error-Correction Layer: inspects Archon financials and collapsed Q-Bit
 * prediction deltas to surface anomalies and corrective guidance.
 */
export function detectErrorAnomalies(
  archons: ArchonRecord[],
  qbits: QBitCandidate[],
  opportunities: OpportunityRecord[],
): ErrorCorrectionAlert[] {
  const alerts: ErrorCorrectionAlert[] = [];

  for (const archon of archons) {
    if (archon.status === 'RETIRED') continue;
    const net = archon.verifiedRevenue - archon.operatingExpenses;
    if (net < 0) {
      alerts.push({
        id: `err-margin-${archon.id}`,
        severity: 'CRITICAL',
        category: 'NEGATIVE_MARGIN',
        archonId: archon.id,
        message: `${archon.name} is operating at a net loss ($${net.toFixed(2)}).`,
        remediation:
          'Throttle operating expenses, terminate negative-ROI swarm tasks, and re-allocate to high-margin automation opportunities.',
      });
    }
    if (archon.predictionAccuracy < 0.6) {
      alerts.push({
        id: `err-acc-${archon.id}`,
        severity: 'WARN',
        category: 'PREDICTION_DRIFT',
        archonId: archon.id,
        message: `${archon.name} prediction accuracy (${(archon.predictionAccuracy * 100).toFixed(1)}%) dropped below 60% threshold.`,
        remediation:
          'Recalibrate Q-Bit confidence intervals and require additional Web Sentinel source validation before wave collapse.',
      });
    }
  }

  for (const q of qbits) {
    if (q.collapsed && q.selected && q.actualOutcome !== null && q.expectedOutcome > 0) {
      const drift = Math.abs(q.actualOutcome - q.expectedOutcome) / q.expectedOutcome;
      if (drift > 0.35) {
        alerts.push({
          id: `err-qbit-${q.id}`,
          severity: 'WARN',
          category: 'PREDICTION_DRIFT',
          archonId: q.archonId,
          message: `Strategy "${q.strategyName}" diverged ${(drift * 100).toFixed(0)}% from expected outcome.`,
          remediation:
            'Archive divergence lesson in Shared Evolutionary Memory and down-weight similar market assumptions.',
        });
      }
    }
  }

  for (const opp of opportunities) {
    if (opp.status === 'DEPLOYED' && opp.legalRisk >= 65) {
      alerts.push({
        id: `err-risk-${opp.id}`,
        severity: 'CRITICAL',
        category: 'RISK_EXPOSURE',
        archonId: opp.assignedArchonId,
        message: `Deployed opportunity "${opp.title}" carries elevated legal/operational risk (${opp.legalRisk}/100).`,
        remediation: 'Require Tier 4/5 operator verification before scaling external campaigns.',
      });
    }
  }

  return alerts;
}

export function enforcePermissionTier(args: {
  requiredTier: PermissionTier;
  approvedTier: PermissionTier;
  emergencyContained: boolean;
  actionName: string;
}): { allowed: boolean; reason: string } {
  if (args.emergencyContained) {
    return {
      allowed: false,
      reason: `Action "${args.actionName}" blocked: Emergency Containment protocol is active.`,
    };
  }
  if (args.requiredTier > args.approvedTier) {
    return {
      allowed: false,
      reason: `Action "${args.actionName}" requires Tier ${args.requiredTier} authorization (current ceiling: Tier ${args.approvedTier}).`,
    };
  }
  return {
    allowed: true,
    reason: `Authorized at Tier ${args.requiredTier}.`,
  };
}

export function computeNextEvolutionLevel(
  currentLevel: number,
  netProfit: number,
  accuracy: number,
  levels: typeof EVOLUTION_LEVELS,
): number {
  let eligible = currentLevel;
  for (const lvl of levels) {
    if (lvl.level > currentLevel && netProfit >= lvl.minNetProfit && accuracy >= lvl.minAccuracy) {
      eligible = lvl.level;
    }
  }
  return Math.min(9, Math.max(currentLevel, eligible));
}
