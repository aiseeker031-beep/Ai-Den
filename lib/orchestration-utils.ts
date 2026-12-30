import { z } from 'zod';
import {
  AgentResultSchema,
  OrchestratorPlanSchema,
  type AgentResult,
  type ExecutionStep,
} from './types';

/**
 * Safely extracts JSON from a model response that may wrap it in Markdown code fences or prose.
 */
export function extractJsonBlock(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

/**
 * Validates and parses an Orchestrator plan response with strict Zod checking
 * and agent ID normalization.
 */
export function parseOrchestratorPlan(
  rawText: string,
  validAgentIds: string[],
): z.infer<typeof OrchestratorPlanSchema> {
  const jsonStr = extractJsonBlock(rawText);
  const parsed = JSON.parse(jsonStr);
  const validated = OrchestratorPlanSchema.parse(parsed);

  const validSet = new Set(validAgentIds);
  const fallbackAgent = validAgentIds.find((id) => id !== 'agent-manager') || validAgentIds[0];

  const normalizedSteps = validated.steps.map((step) => ({
    ...step,
    agentId: validSet.has(step.agentId) ? step.agentId : fallbackAgent,
  }));

  // Strip cyclic or unknown dependencies so DAG never deadlocks
  const stepIds = new Set(normalizedSteps.map((s) => s.id));
  const seen = new Set<string>();
  const acyclicSteps = normalizedSteps.map((step) => {
    const safeDeps = step.dependsOn.filter((dep) => stepIds.has(dep) && dep !== step.id && seen.has(dep));
    seen.add(step.id);
    return { ...step, dependsOn: safeDeps };
  });

  return {
    summary: validated.summary,
    steps: acyclicSteps,
  };
}

/**
 * Validates and parses an individual specialist agent result with Zod.
 */
export function parseAgentResult(rawText: string, expectedAgentId: string): AgentResult {
  const jsonStr = extractJsonBlock(rawText);
  const parsed = JSON.parse(jsonStr);
  const candidate = {
    agentId: expectedAgentId,
    status: parsed.status ?? 'completed',
    summary: parsed.summary ?? parsed.handoffMessage ?? 'Completed assigned objective.',
    findings: Array.isArray(parsed.findings) ? parsed.findings.map(String) : [],
    artifacts: Array.isArray(parsed.artifacts) ? parsed.artifacts : [],
    nextAgentIds: Array.isArray(parsed.nextAgentIds) ? parsed.nextAgentIds.map(String) : [],
    toolRequests: Array.isArray(parsed.toolRequests) ? parsed.toolRequests : [],
    handoffMessage: typeof parsed.handoffMessage === 'string' ? parsed.handoffMessage : '',
  };
  return AgentResultSchema.parse(candidate);
}

/**
 * Pure DAG selector: returns all pending steps whose dependencies are all completed.
 */
export function getRunnableSteps(steps: ExecutionStep[]): ExecutionStep[] {
  const statusMap = new Map(steps.map((s) => [s.id, s.status]));
  return steps.filter((step) => {
    if (step.status !== 'pending') return false;
    return step.dependsOn.every((depId) => statusMap.get(depId) === 'completed');
  });
}

/**
 * Computes overall task progress percentage (0..100) from step states.
 */
export function computePlanProgress(steps: ExecutionStep[]): number {
  if (steps.length === 0) return 0;
  let score = 0;
  for (const s of steps) {
    if (s.status === 'completed' || s.status === 'skipped') score += 1;
    else if (s.status === 'running' || s.status === 'awaiting_approval') score += 0.45;
  }
  return Math.round((score / steps.length) * 100);
}

/**
 * Finds downstream agents waiting on a completed step so physical handoffs follow actual DAG edges.
 */
export function getDownstreamStepAgents(steps: ExecutionStep[], completedStepId: string): string[] {
  const ids = new Set<string>();
  for (const step of steps) {
    if (step.dependsOn.includes(completedStepId)) {
      ids.add(step.agentId);
    }
  }
  return Array.from(ids);
}
