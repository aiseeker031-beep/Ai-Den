import { describe, expect, it } from 'vitest';
import { computeLineDiff } from '../lib/diff';
import {
  computePlanProgress,
  getRunnableSteps,
  parseOrchestratorPlan,
} from '../lib/orchestration-utils';
import { normalizeModelEntry, selectPreferredModel } from '../lib/server/coarena';
import {
  WorkspaceSecurityError,
  resolveSafeWorkspacePath,
} from '../lib/server/workspace-tools';

describe('AGENT HQ Core Suite', () => {
  it('computes line diffs cleanly', () => {
    const res = computeLineDiff('a\nb', 'a\nc', 'demo.txt');
    expect(res.additions).toBe(1);
    expect(res.deletions).toBe(1);
  });

  it('prefers deepseek-v4-1-flash-1017 when free', () => {
    const freePref = normalizeModelEntry({
      id: 'deepseek-v4-1-flash-1017',
      pricing: { prompt: 0, completion: 0 },
    });
    const paid = normalizeModelEntry({
      id: 'gpt-paid',
      pricing: { prompt: 1, completion: 2 },
    });
    expect(selectPreferredModel([paid, freePref])).toBe('deepseek-v4-1-flash-1017');
  });

  it('schedules dependency-ready steps and computes progress', () => {
    const plan = parseOrchestratorPlan(
      JSON.stringify({
        summary: 'Test DAG',
        steps: [
          { id: '1', title: 'Spec', agentId: 'agent-planner', objective: 'Write spec', dependsOn: [] },
          { id: '2', title: 'UI', agentId: 'agent-frontend', objective: 'Build UI', dependsOn: ['1'] },
        ],
      }),
      ['agent-planner', 'agent-frontend'],
    );
    const steps = plan.steps.map((s) => ({ ...s, status: 'pending' as const, retryCount: 0 }));
    expect(getRunnableSteps(steps).map((s) => s.id)).toEqual(['1']);
    expect(computePlanProgress(steps)).toBe(0);
  });

  it('blocks workspace path traversal attempts', () => {
    expect(() => resolveSafeWorkspacePath('../package.json')).toThrow(WorkspaceSecurityError);
    expect(resolveSafeWorkspacePath('README.md').normalizedRel).toBe('README.md');
  });
});
