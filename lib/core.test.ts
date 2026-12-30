import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { computeLineDiff } from './diff';
import {
  computePlanProgress,
  extractJsonBlock,
  getDownstreamStepAgents,
  getRunnableSteps,
  parseAgentResult,
  parseOrchestratorPlan,
} from './orchestration-utils';
import { normalizeModelEntry, selectPreferredModel } from './server/coarena';
import {
  WorkspaceSecurityError,
  resolveSafeWorkspacePath,
} from './server/workspace-tools';
import { DEFAULT_AGENTS } from './default-workforce';
import { computeOfficeWaypoints, computePathLength } from '../components/office3d/pathfinding';
import { loadStore, mutateStore, resetStoreCacheForTests } from './server/store';

test('computeLineDiff produces accurate additions, deletions, and unified lines', () => {
  const diff = computeLineDiff('const a = 1;\nconst b = 2;', 'const a = 1;\nconst b = 3;\nconst c = 4;', 'src/demo.ts');
  assert.equal(diff.additions, 2);
  assert.equal(diff.deletions, 1);
  assert.match(diff.unified, /\+ const b = 3;/);
  assert.match(diff.unified, /- const b = 2;/);
});

test('extractJsonBlock extracts JSON from markdown code fences', () => {
  const raw = 'Here is the plan:\n```json\n{"summary":"ok","steps":[]}\n```';
  assert.equal(extractJsonBlock(raw), '{"summary":"ok","steps":[]}');
});

test('parseOrchestratorPlan normalizes unknown agents and strips cyclic deps', () => {
  const raw = JSON.stringify({
    summary: 'Auth plan',
    steps: [
      {
        id: 's1',
        title: 'Design',
        agentId: 'agent-designer',
        objective: 'Create UI spec',
        dependsOn: ['s2'], // forward cycle should be stripped
      },
      {
        id: 's2',
        title: 'Frontend',
        agentId: 'non-existent-agent',
        objective: 'Build login form',
        dependsOn: ['s1'],
      },
    ],
  });

  const plan = parseOrchestratorPlan(raw, ['agent-designer', 'agent-frontend']);
  assert.equal(plan.steps[0].dependsOn.length, 0);
  assert.equal(plan.steps[1].agentId, 'agent-designer');
  assert.deepEqual(plan.steps[1].dependsOn, ['s1']);
});

test('DAG scheduler selects runnable steps and calculates progress', () => {
  const steps = [
    {
      id: 's1',
      title: 'Design',
      agentId: 'agent-designer',
      objective: 'Spec',
      dependsOn: [],
      expectedOutputs: [],
      requiresCheck: 'none' as const,
      status: 'completed' as const,
      retryCount: 0,
    },
    {
      id: 's2',
      title: 'Frontend',
      agentId: 'agent-frontend',
      objective: 'UI',
      dependsOn: ['s1'],
      expectedOutputs: [],
      requiresCheck: 'none' as const,
      status: 'pending' as const,
      retryCount: 0,
    },
    {
      id: 's3',
      title: 'Backend',
      agentId: 'agent-backend',
      objective: 'API',
      dependsOn: ['s1'],
      expectedOutputs: [],
      requiresCheck: 'none' as const,
      status: 'pending' as const,
      retryCount: 0,
    },
    {
      id: 's4',
      title: 'QA',
      agentId: 'agent-qa',
      objective: 'Test',
      dependsOn: ['s2', 's3'],
      expectedOutputs: [],
      requiresCheck: 'test' as const,
      status: 'pending' as const,
      retryCount: 0,
    },
  ];

  const runnable = getRunnableSteps(steps);
  assert.deepEqual(
    runnable.map((s) => s.id),
    ['s2', 's3'],
  );
  assert.equal(computePlanProgress(steps), 25);
  assert.deepEqual(getDownstreamStepAgents(steps, 's1'), ['agent-frontend', 'agent-backend']);
});

test('parseAgentResult validates structured specialist output', () => {
  const res = parseAgentResult(
    JSON.stringify({
      status: 'completed',
      summary: 'Built login form',
      findings: ['Accessible labels added'],
      artifacts: [{ title: 'Login Form', type: 'code', content: '<form />' }],
      handoffMessage: 'Ready for backend integration',
    }),
    'agent-frontend',
  );
  assert.equal(res.agentId, 'agent-frontend');
  assert.equal(res.artifacts.length, 1);
});

test('Coarena model selection prefers deepseek-v4-1-flash-1017 when free, else fallback free model', () => {
  const m1 = normalizeModelEntry({ id: 'paid-model', pricing: { prompt: '0.002', completion: '0.004' } });
  const m2 = normalizeModelEntry({ id: 'deepseek-v4-1-flash-1017', pricing: { prompt: 0, completion: 0 } });
  const m3 = normalizeModelEntry({ id: 'alt-free-model', pricing: { prompt: '0', completion: '0' } });

  assert.equal(m1.isFree, false);
  assert.equal(m2.isFree, true);
  assert.equal(selectPreferredModel([m1, m2, m3]), 'deepseek-v4-1-flash-1017');
  assert.equal(selectPreferredModel([m1, m3]), 'alt-free-model');
});

test('Workspace path confinement rejects traversal and absolute paths', () => {
  const safe = resolveSafeWorkspacePath('src/auth.mjs');
  assert.equal(safe.normalizedRel, 'src/auth.mjs');

  assert.throws(
    () => resolveSafeWorkspacePath('../../package.json'),
    WorkspaceSecurityError,
  );
  assert.throws(
    () => resolveSafeWorkspacePath('/etc/passwd'),
    WorkspaceSecurityError,
  );
  assert.throws(
    () => resolveSafeWorkspacePath('src/bad\0file.ts'),
    WorkspaceSecurityError,
  );
});

test('3D corridor pathfinder routes cleanly through office doors', () => {
  const designer = DEFAULT_AGENTS.find((a) => a.id === 'agent-designer')!;
  const backend = DEFAULT_AGENTS.find((a) => a.id === 'agent-backend')!;
  const pts = computeOfficeWaypoints(designer.office, backend.office);

  assert.ok(pts.length >= 6);
  assert.equal(pts[0].x, designer.office.standPosition.x);
  assert.equal(pts[pts.length - 1].x, backend.office.standPosition.x);
  assert.ok(computePathLength(pts) > 10);
});

test('Server persistence survives store reload from disk', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-hq-test-'));
  const prevDir = process.env.AGENT_HQ_DATA_DIR;
  process.env.AGENT_HQ_DATA_DIR = tmpDir;
  try {
    resetStoreCacheForTests();
    mutateStore((s) => {
      s.settings.globalModel = 'persisted-test-model';
    });
    resetStoreCacheForTests();
    const reloaded = loadStore();
    assert.equal(reloaded.settings.globalModel, 'persisted-test-model');
    assert.equal(reloaded.agents.length, 10);
  } finally {
    process.env.AGENT_HQ_DATA_DIR = prevDir;
    resetStoreCacheForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
