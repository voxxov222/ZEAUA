import 'dotenv/config';
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  evolveChampionAndClone,
  getSystemSnapshot,
  initiateQuantumCollapse,
  recordScanFailure,
  recordVerifiedLedgerTransaction,
  retireArchon,
  runCompetitionEvaluation,
  saveDiscoveredOpportunities,
  setApprovedPermissionTier,
  spawnArchon,
  spawnSwarmForArchon,
  synchronizeAllAgents,
  toggleEmergencyContainment,
} from './server/db.ts';
import { runLiveWebSentinelScan } from './server/gemini.ts';
import type { PermissionTier, SystemTelemetryPayload } from './src/engine/types.ts';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // --- ZEAUA Operational API Routes ---

  app.get('/api/state', (_req, res) => {
    try {
      res.json(getSystemSnapshot());
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/archons/:id/spawn', (req, res) => {
    try {
      const snapshot = spawnArchon(req.params.id);
      res.json(snapshot);
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/archons/:id/retire', (req, res) => {
    try {
      const snapshot = retireArchon(req.params.id);
      res.json(snapshot);
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/swarm/spawn', (req, res) => {
    try {
      const { archonId, objective, count } = req.body ?? {};
      const snapshot = spawnSwarmForArchon(archonId, objective, Number(count) || 3);
      res.json(snapshot);
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/zeaua/sync', (_req, res) => {
    try {
      const snapshot = synchronizeAllAgents();
      res.json(snapshot);
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/quantum/collapse', (req, res) => {
    try {
      const { decisionGroupId } = req.body ?? {};
      const snapshot = initiateQuantumCollapse(decisionGroupId);
      res.json(snapshot);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/sentinel/scan', async (req, res) => {
    try {
      const { focusDomain } = req.body ?? {};
      const candidates = await runLiveWebSentinelScan(focusDomain);
      const snapshot = saveDiscoveredOpportunities(candidates, 'GEMINI_SEARCH');
      res.json(snapshot);
    } catch (err) {
      const message = (err as Error).message;
      recordScanFailure(message);
      res.status(502).json({
        error: message,
        snapshot: getSystemSnapshot(),
      });
    }
  });

  app.post('/api/opportunities', (req, res) => {
    try {
      const body = req.body ?? {};
      if (!body.title || !body.category) {
        res.status(400).json({ error: 'Title and category are required.' });
        return;
      }
      const snapshot = saveDiscoveredOpportunities(
        [
          {
            title: String(body.title),
            category: String(body.category),
            summary: String(body.summary || 'Operator-submitted opportunity vector.'),
            initialCapital: Number(body.initialCapital ?? 250),
            timeToFirstRevenueDays: Number(body.timeToFirstRevenueDays ?? 14),
            marketDemand: Number(body.marketDemand ?? 75),
            competitiveSaturation: Number(body.competitiveSaturation ?? 35),
            expectedRevenue: Number(body.expectedRevenue ?? 2000),
            operatingExpenses: Number(body.operatingExpenses ?? 300),
            scalability: Number(body.scalability ?? 80),
            automationPotential: Number(body.automationPotential ?? 85),
            legalRisk: Number(body.legalRisk ?? 15),
            assignedArchonId: String(body.assignedArchonId || 'archon-A'),
            sources: [],
          },
        ],
        'MANUAL',
      );
      res.json(snapshot);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/ledger', (req, res) => {
    try {
      const { archonId, entryType, amount, recurring, description, sourceRef } = req.body ?? {};
      const snapshot = recordVerifiedLedgerTransaction({
        archonId: String(archonId),
        entryType: entryType === 'EXPENSE' ? 'EXPENSE' : 'REVENUE',
        amount: Number(amount),
        recurring: Boolean(recurring),
        description: String(description || 'Verified transaction'),
        sourceRef: String(sourceRef || 'MANUAL-VERIFIED'),
      });
      res.json(snapshot);
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/tournament/compete', (_req, res) => {
    try {
      const snapshot = runCompetitionEvaluation();
      res.json(snapshot);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/tournament/evolve', (_req, res) => {
    try {
      const snapshot = evolveChampionAndClone();
      res.json(snapshot);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/containment', (req, res) => {
    try {
      const engage = Boolean(req.body?.engage);
      const snapshot = toggleEmergencyContainment(engage);
      res.json(snapshot);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/permissions', (req, res) => {
    try {
      const tier = Number(req.body?.tier) as PermissionTier;
      if (![1, 2, 3, 4, 5].includes(tier)) {
        res.status(400).json({ error: 'Permission tier must be between 1 and 5.' });
        return;
      }
      const snapshot = setApprovedPermissionTier(tier);
      res.json(snapshot);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/telemetry', (_req, res) => {
    const cpus = os.cpus();
    const loadAvg = os.loadavg();
    const cpuCount = Math.max(1, cpus.length);
    const cpuUtil = Math.min(100, Number(((loadAvg[0] / cpuCount) * 100).toFixed(1)));
    const mem = process.memoryUsage();
    const snap = getSystemSnapshot();

    const payload: SystemTelemetryPayload = {
      hostname: os.hostname(),
      platform: `${os.platform()} ${os.release()}`,
      uptimeSeconds: Math.floor(process.uptime()),
      cpuModel: cpus[0]?.model ?? 'Unavailable',
      cpuCores: cpuCount,
      loadAvg1m: Number(loadAvg[0].toFixed(2)),
      loadAvg5m: Number(loadAvg[1].toFixed(2)),
      cpuUtilizationPercent: cpuUtil,
      memoryTotalBytes: os.totalmem(),
      memoryFreeBytes: os.freemem(),
      processRssBytes: mem.rss,
      processHeapUsedBytes: mem.heapUsed,
      gpuUtilizationPercent: null,
      gpuTelemetryNote: 'Hardware GPU telemetry unavailable in container/browser runtime',
      activeQueueCount: snap.swarmAgents.filter(
        (s) => s.status === 'QUEUED' || s.status === 'DEPLOYED' || s.status === 'ANALYZING',
      ).length,
      activeSwarmCount: snap.swarmAgents.filter((s) => s.status !== 'TERMINATED').length,
      timestamp: new Date().toISOString(),
    };
    res.json(payload);
  });

  // --- Vite Dev Middleware or Static Production Assets ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZEAUA Quantum Genesis Chamber server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
