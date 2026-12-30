import {
  computePlanProgress,
  getDownstreamStepAgents,
  getRunnableSteps,
  parseAgentResult,
  parseOrchestratorPlan,
} from '../orchestration-utils';
import type {
  AgentConfig,
  ExecutionPlan,
  ExecutionStep,
  TaskPriority,
  TaskRecord,
} from '../types';
import { runCoarenaCompletion } from './coarena';
import {
  loadStore,
  makeId,
  mutateStore,
  recordAgentMessage,
  recordAndBroadcastEvent,
  recordArtifact,
  recordToolCall,
  updateAgentState,
} from './store';
import {
  listWorkspaceFiles,
  proposeWorkspaceFileChange,
  readWorkspaceFile,
  runPermittedWorkspaceCheck,
} from './workspace-tools';

const MAX_STEP_RETRIES = 2;

const globalForOrchestrator = globalThis as unknown as {
  __activeTaskIds?: Set<string>;
  __pausedTaskIds?: Set<string>;
  __cancelledTaskIds?: Set<string>;
  __replayTimers?: Map<string, NodeJS.Timeout[]>;
};

function getActiveSet(): Set<string> {
  if (!globalForOrchestrator.__activeTaskIds) {
    globalForOrchestrator.__activeTaskIds = new Set();
  }
  return globalForOrchestrator.__activeTaskIds;
}

function getPausedSet(): Set<string> {
  if (!globalForOrchestrator.__pausedTaskIds) {
    globalForOrchestrator.__pausedTaskIds = new Set();
  }
  return globalForOrchestrator.__pausedTaskIds;
}

function getCancelledSet(): Set<string> {
  if (!globalForOrchestrator.__cancelledTaskIds) {
    globalForOrchestrator.__cancelledTaskIds = new Set();
  }
  return globalForOrchestrator.__cancelledTaskIds;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getTask(taskId: string): TaskRecord | undefined {
  return loadStore().tasks.find((t) => t.id === taskId);
}

function getAgent(agentId: string): AgentConfig | undefined {
  return loadStore().agents.find((a) => a.id === agentId);
}

function setTaskPatch(taskId: string, patch: Partial<TaskRecord>): void {
  mutateStore((store) => {
    const task = store.tasks.find((t) => t.id === taskId);
    if (task) Object.assign(task, patch);
  });
}

function updateStepPatch(taskId: string, stepId: string, patch: Partial<ExecutionStep>): void {
  mutateStore((store) => {
    const task = store.tasks.find((t) => t.id === taskId);
    const step = task?.plan?.steps.find((s) => s.id === stepId);
    if (step) {
      Object.assign(step, patch);
      if (task?.plan) {
        task.progress = computePlanProgress(task.plan.steps);
      }
    }
  });
}

export function createTaskRecord(input: {
  title: string;
  description: string;
  priority: TaskPriority;
  projectId?: string;
}): TaskRecord {
  const store = loadStore();
  const projectId = input.projectId || store.settings.activeProjectId || store.projects[0]?.id || 'proj-workspace-default';

  const task: TaskRecord = {
    id: makeId('task'),
    projectId,
    title: input.title.trim(),
    description: input.description.trim(),
    priority: input.priority,
    status: 'queued',
    assignedAgentIds: ['agent-manager'],
    progress: 0,
    currentStage: 'Queued for AI Manager orchestration',
    createdAt: new Date().toISOString(),
  };

  mutateStore((s) => {
    s.tasks.unshift(task);
  });

  recordAndBroadcastEvent({
    type: 'task_created',
    taskId: task.id,
    title: task.title,
  });

  return task;
}

export function startTaskExecution(taskId: string): { started: boolean; reason?: string } {
  const active = getActiveSet();
  if (active.has(taskId)) {
    return { started: false, reason: 'Task is already actively executing.' };
  }
  const task = getTask(taskId);
  if (!task) {
    return { started: false, reason: 'Task not found.' };
  }
  if (task.status === 'completed' || task.status === 'cancelled') {
    return { started: false, reason: `Task is already ${task.status}.` };
  }

  getPausedSet().delete(taskId);
  getCancelledSet().delete(taskId);
  active.add(taskId);

  // Fire-and-forget async orchestrator loop
  void runTaskPipeline(taskId).finally(() => {
    active.delete(taskId);
  });

  return { started: true };
}

export function pauseTask(taskId: string): void {
  getPausedSet().add(taskId);
  setTaskPatch(taskId, { status: 'paused', currentStage: 'Paused by operator' });
  recordAndBroadcastEvent({ type: 'task_status_changed', taskId, status: 'paused' });
}

export function resumeTask(taskId: string): { started: boolean; reason?: string } {
  getPausedSet().delete(taskId);
  const task = getTask(taskId);
  if (!task) return { started: false, reason: 'Task not found' };
  setTaskPatch(taskId, { status: 'in_progress', currentStage: 'Resuming orchestration' });
  recordAndBroadcastEvent({ type: 'task_status_changed', taskId, status: 'in_progress' });
  return startTaskExecution(taskId);
}

export function cancelTask(taskId: string): void {
  getCancelledSet().add(taskId);
  getPausedSet().delete(taskId);
  setTaskPatch(taskId, {
    status: 'cancelled',
    currentStage: 'Cancelled by operator',
    completedAt: new Date().toISOString(),
  });
  // Reset any agents currently assigned to this task
  const store = loadStore();
  for (const agent of store.agents) {
    if (agent.currentTaskId === taskId) {
      updateAgentState(agent.id, {
        status: 'Idle',
        currentTaskId: null,
        currentObjective: null,
        currentActivity: 'Ready',
        progress: 0,
      });
    }
  }
  recordAndBroadcastEvent({ type: 'task_status_changed', taskId, status: 'cancelled' });
}

export function retryTaskStep(taskId: string, stepId?: string): { started: boolean; reason?: string } {
  mutateStore((store) => {
    const task = store.tasks.find((t) => t.id === taskId);
    if (!task) return;
    task.error = undefined;
    task.status = 'in_progress';
    task.currentStage = 'Retrying failed step';
    if (task.plan) {
      for (const step of task.plan.steps) {
        if ((stepId && step.id === stepId) || (!stepId && step.status === 'failed')) {
          step.status = 'pending';
          step.error = undefined;
        }
      }
      task.progress = computePlanProgress(task.plan.steps);
    }
  });
  recordAndBroadcastEvent({ type: 'task_status_changed', taskId, status: 'in_progress' });
  return startTaskExecution(taskId);
}

export function reassignTaskStep(
  taskId: string,
  stepId: string,
  newAgentId: string,
): { ok: boolean; error?: string } {
  const store = loadStore();
  const agent = store.agents.find((a) => a.id === newAgentId && a.enabled);
  if (!agent) {
    return { ok: false, error: 'Target agent does not exist or is disabled.' };
  }

  let updated = false;
  mutateStore((s) => {
    const task = s.tasks.find((t) => t.id === taskId);
    const step = task?.plan?.steps.find((st) => st.id === stepId);
    if (task && step) {
      step.agentId = newAgentId;
      step.status = 'pending';
      step.error = undefined;
      if (!task.assignedAgentIds.includes(newAgentId)) {
        task.assignedAgentIds.push(newAgentId);
      }
      updated = true;
    }
  });

  if (!updated) {
    return { ok: false, error: 'Task or step not found.' };
  }

  recordAndBroadcastEvent({
    type: 'agent_assigned',
    agentId: newAgentId,
    taskId,
    objective: `Reassigned step ${stepId}`,
  });
  recordAgentMessage({
    taskId,
    agentId: 'agent-manager',
    toAgentId: newAgentId,
    role: 'system',
    content: `Step ${stepId} reassigned to ${agent.name} (${agent.role}).`,
  });

  return { ok: true };
}

export function simulateStepFailure(taskId: string, stepId?: string): { ok: boolean; error?: string } {
  const task = getTask(taskId);
  if (!task) return { ok: false, error: 'Task not found.' };

  let targetAgentId = 'agent-frontend';
  let targetStepTitle = 'Active execution stage';

  mutateStore((store) => {
    const t = store.tasks.find((x) => x.id === taskId);
    if (!t) return;
    if (t.plan && t.plan.steps.length > 0) {
      const step =
        (stepId ? t.plan.steps.find((s) => s.id === stepId) : undefined) ||
        t.plan.steps.find((s) => s.status === 'running' || s.status === 'pending') ||
        t.plan.steps[0];
      step.status = 'failed';
      step.error = 'Simulated agent execution failure for recovery verification.';
      targetAgentId = step.agentId;
      targetStepTitle = step.title;
    }
    t.status = 'failed';
    t.error = `Agent failure during "${targetStepTitle}" — use Retry or Reassign to recover.`;
    t.currentStage = `Failed on ${targetStepTitle}`;
  });

  updateAgentState(targetAgentId, {
    status: 'Blocked',
    currentTaskId: taskId,
    currentActivity: `Failed: ${targetStepTitle}`,
  });

  recordAgentMessage({
    taskId,
    agentId: targetAgentId,
    role: 'error',
    content: `Simulated failure triggered on "${targetStepTitle}". Task paused for retry or reassignment.`,
  });

  recordAndBroadcastEvent({
    type: 'agent_failed',
    agentId: targetAgentId,
    taskId,
    error: `Simulated failure on ${targetStepTitle}`,
  });
  recordAndBroadcastEvent({
    type: 'task_failed',
    taskId,
    error: `Failed on ${targetStepTitle}`,
  });

  return { ok: true };
}

async function runTaskPipeline(taskId: string): Promise<void> {
  const task = getTask(taskId);
  if (!task) return;

  try {
    setTaskPatch(taskId, {
      status: task.plan ? 'in_progress' : 'planning',
      startedAt: task.startedAt || new Date().toISOString(),
      error: undefined,
    });

    // Phase 1: AI Manager decomposes task into a structured DAG execution plan
    if (!getTask(taskId)?.plan) {
      await generateExecutionPlan(taskId);
    }

    if (getCancelledSet().has(taskId) || getPausedSet().has(taskId)) return;

    // Phase 2: Dependency-aware execution loop (parallel independent steps bounded by concurrency)
    setTaskPatch(taskId, {
      status: 'in_progress',
      currentStage: 'Executing multi-agent workflow',
    });
    recordAndBroadcastEvent({ type: 'task_status_changed', taskId, status: 'in_progress' });

    while (true) {
      if (getCancelledSet().has(taskId)) return;
      if (getPausedSet().has(taskId)) return;

      const current = getTask(taskId);
      if (!current?.plan) break;

      const steps = current.plan.steps;
      if (steps.every((s) => s.status === 'completed' || s.status === 'skipped')) {
        break;
      }

      const failedSteps = steps.filter((s) => s.status === 'failed');
      if (failedSteps.length > 0) {
        const firstErr = failedSteps[0].error || 'One or more workflow steps failed.';
        setTaskPatch(taskId, {
          status: 'failed',
          error: firstErr,
          currentStage: `Blocked by failed step: ${failedSteps[0].title}`,
        });
        recordAndBroadcastEvent({ type: 'task_failed', taskId, error: firstErr });
        return;
      }

      const runnable = getRunnableSteps(steps);
      if (runnable.length === 0) {
        const awaiting = steps.some((s) => s.status === 'awaiting_approval');
        if (awaiting) {
          setTaskPatch(taskId, {
            status: 'awaiting_approval',
            currentStage: 'Awaiting operator approval on workspace changes',
          });
          recordAndBroadcastEvent({
            type: 'task_status_changed',
            taskId,
            status: 'awaiting_approval',
          });
        }
        return;
      }

      const concurrency = Math.max(1, loadStore().settings.maxConcurrency || 2);
      const batch = runnable.slice(0, concurrency);

      await Promise.all(batch.map((step) => executeSingleStep(taskId, step.id)));
    }

    if (getCancelledSet().has(taskId) || getPausedSet().has(taskId)) return;

    // Phase 3: Manager synthesizes final completion report
    await finalizeTaskReport(taskId);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Orchestration error';
    setTaskPatch(taskId, {
      status: 'failed',
      error: message,
      currentStage: 'Failed during orchestration',
    });
    updateAgentState('agent-manager', {
      status: 'Blocked',
      currentActivity: message.slice(0, 120),
    });
    recordAgentMessage({
      taskId,
      agentId: 'agent-manager',
      role: 'error',
      content: message,
    });
    recordAndBroadcastEvent({
      type: 'agent_failed',
      agentId: 'agent-manager',
      taskId,
      error: message,
    });
    recordAndBroadcastEvent({
      type: 'task_failed',
      taskId,
      error: message,
    });
  }
}

async function generateExecutionPlan(taskId: string): Promise<void> {
  const store = loadStore();
  const task = store.tasks.find((t) => t.id === taskId)!;
  const manager = store.agents.find((a) => a.id === 'agent-manager') || store.agents[0];
  const enabledSpecialists = store.agents.filter((a) => a.enabled && a.id !== manager.id);

  updateAgentState(manager.id, {
    status: 'Planning',
    currentTaskId: taskId,
    currentObjective: `Plan execution for: ${task.title}`,
    currentActivity: 'Walking to task board and decomposing subtasks',
    progress: 20,
  });
  recordAndBroadcastEvent({
    type: 'agent_started',
    agentId: manager.id,
    taskId,
  });
  recordAndBroadcastEvent({
    type: 'agent_working',
    agentId: manager.id,
    taskId,
    activity: 'Decomposing task into specialist DAG via Coarena AI',
    progress: 40,
  });

  const workspaceListing = listWorkspaceFiles()
    .filter((f) => f.type === 'file')
    .slice(0, 25)
    .map((f) => f.path);

  const rosterPrompt = enabledSpecialists
    .map((a) => `- ${a.id}: ${a.name} (${a.role}) — skills: ${a.skills.join(', ')}`)
    .join('\n');

  const userPrompt = [
    `User Task Title: ${task.title}`,
    `User Task Description: ${task.description}`,
    `Priority: ${task.priority}`,
    `Workspace Files: ${workspaceListing.length > 0 ? workspaceListing.join(', ') : '(empty workspace)'}`,
    ``,
    `Available Enabled Specialist Agents:`,
    rosterPrompt,
    ``,
    `Return ONLY valid JSON matching this exact schema:`,
    `{`,
    `  "summary": "Brief execution strategy",`,
    `  "steps": [`,
    `    {`,
    `      "id": "step-1",`,
    `      "title": "Short step title",`,
    `      "agentId": "one of the available specialist agent IDs above",`,
    `      "objective": "Clear, specific deliverable for this agent",`,
    `      "dependsOn": [],`,
    `      "expectedOutputs": ["Artifact title"],`,
    `      "requiresCheck": "none" | "lint" | "test" | "build"`,
    `    }`,
    `  ]`,
    `}`,
    `Select 3 to 6 relevant specialist steps in logical dependency order (include QA or Security when code or architecture is involved, and set requiresCheck to "test" or "build" for QA/DevOps steps when appropriate).`,
  ].join('\n');

  const completion = await runCoarenaCompletion({
    model: manager.modelOverride,
    systemPrompt: `${manager.systemPrompt}\nAlways respond with strict JSON only, without prose outside the JSON object.`,
    userPrompt,
    expectJson: true,
    temperature: 0.25,
    maxTokens: 1400,
  });

  const validIds = enabledSpecialists.map((a) => a.id);
  const parsed = parseOrchestratorPlan(completion.text, validIds);

  const plan: ExecutionPlan = {
    id: makeId('plan'),
    taskId,
    summary: parsed.summary,
    createdAt: new Date().toISOString(),
    steps: parsed.steps.map((s) => ({
      ...s,
      status: 'pending',
      retryCount: 0,
    })),
  };

  const assignedIds = Array.from(new Set([manager.id, ...plan.steps.map((s) => s.agentId)]));

  mutateStore((s) => {
    const t = s.tasks.find((x) => x.id === taskId);
    if (t) {
      t.plan = plan;
      t.assignedAgentIds = assignedIds;
      t.currentStage = `Plan created (${plan.steps.length} specialist stages)`;
      t.progress = 10;
    }
    const mgr = s.agents.find((a) => a.id === manager.id);
    if (mgr) {
      mgr.stats.totalTokens += completion.usage.totalTokens;
      mgr.stats.lastRequestId = completion.requestId;
      mgr.stats.avgLatencyMs = Math.round((mgr.stats.avgLatencyMs + completion.latencyMs) / 2);
    }
  });

  recordAgentMessage({
    taskId,
    agentId: manager.id,
    role: 'system',
    content: `Execution plan ready: ${plan.summary} (${plan.steps.length} stages: ${plan.steps.map((s) => s.title).join(' -> ')})`,
    providerRequestId: completion.requestId ?? undefined,
    modelUsed: completion.model,
  });

  recordAndBroadcastEvent({
    type: 'plan_created',
    taskId,
    stepCount: plan.steps.length,
  });

  for (const step of plan.steps) {
    recordAndBroadcastEvent({
      type: 'agent_assigned',
      agentId: step.agentId,
      taskId,
      objective: step.objective,
    });
  }

  // Visual handoff from Manager to entry-stage agents
  const entrySteps = plan.steps.filter((s) => s.dependsOn.length === 0);
  const briefArtifact = recordArtifact({
    taskId,
    agentId: manager.id,
    title: 'Orchestration Execution Plan',
    type: 'specification',
    summary: plan.summary,
    content: JSON.stringify(plan, null, 2),
    providerRequestId: completion.requestId ?? undefined,
  });

  for (const entry of entrySteps) {
    recordAndBroadcastEvent({
      type: 'handoff_started',
      from: manager.id,
      to: entry.agentId,
      taskId,
      artifactId: briefArtifact.id,
      title: `Brief: ${entry.title}`,
    });
    await delay(900);
    recordAndBroadcastEvent({
      type: 'handoff_completed',
      from: manager.id,
      to: entry.agentId,
      taskId,
      artifactId: briefArtifact.id,
    });
  }

  updateAgentState(manager.id, {
    status: 'Reviewing',
    currentActivity: 'Monitoring specialist execution',
    progress: 100,
  });
}

async function executeSingleStep(taskId: string, stepId: string): Promise<void> {
  const store = loadStore();
  const task = store.tasks.find((t) => t.id === taskId);
  const step = task?.plan?.steps.find((s) => s.id === stepId);
  if (!task || !step) return;

  const agent = getAgent(step.agentId);
  if (!agent) {
    updateStepPatch(taskId, stepId, { status: 'failed', error: `Agent ${step.agentId} missing.` });
    return;
  }

  updateStepPatch(taskId, stepId, {
    status: 'running',
    startedAt: new Date().toISOString(),
    error: undefined,
  });
  setTaskPatch(taskId, { currentStage: `${agent.shortTitle}: ${step.title}` });

  updateAgentState(agent.id, {
    status: 'Working',
    currentTaskId: taskId,
    currentObjective: step.objective,
    currentActivity: `Working on: ${step.title}`,
    progress: 25,
  });
  recordAndBroadcastEvent({ type: 'agent_started', agentId: agent.id, taskId });
  recordAndBroadcastEvent({
    type: 'agent_working',
    agentId: agent.id,
    taskId,
    activity: step.title,
    progress: 35,
  });

  // Gather focused context ONLY from direct dependencies + workspace overview (not whole chat)
  const freshStore = loadStore();
  const depSteps = (task.plan?.steps || []).filter((s) => step.dependsOn.includes(s.id));
  const depAgentIds = new Set(depSteps.map((s) => s.agentId));
  const relevantArtifacts = freshStore.artifacts
    .filter((a) => a.taskId === taskId && (depAgentIds.has(a.agentId) || a.agentId === 'agent-manager'))
    .slice(0, 4);

  const workspaceFiles = listWorkspaceFiles()
    .filter((f) => f.type === 'file')
    .slice(0, 12);
  let sampleFileSnippet = '';
  if (workspaceFiles.length > 0) {
    try {
      const firstCode = workspaceFiles.find((f) => f.path.startsWith('src/')) || workspaceFiles[0];
      const read = readWorkspaceFile(firstCode.path);
      sampleFileSnippet = `Sample workspace file (${read.path}):\n${read.content.slice(0, 1200)}`;
    } catch {
      sampleFileSnippet = '';
    }
  }

  const userPrompt = [
    `Original Request: ${task.title} — ${task.description}`,
    `Your Assigned Step: ${step.title}`,
    `Your Objective: ${step.objective}`,
    `Expected Outputs: ${step.expectedOutputs.join(', ') || 'Structured deliverable'}`,
    ``,
    `Relevant Upstream Outputs:`,
    relevantArtifacts.length > 0
      ? relevantArtifacts
          .map((a) => `[${a.title}] (${a.type}): ${a.summary}\n${a.content.slice(0, 900)}`)
          .join('\n---\n')
      : 'None yet (entry stage).',
    ``,
    `Workspace Files Available: ${workspaceFiles.map((f) => f.path).join(', ') || 'None'}`,
    sampleFileSnippet,
    ``,
    `Available Controlled Tools (optional in toolRequests):`,
    `- "read_workspace_file" (path)`,
    `- "propose_file_modify" or "propose_file_create" (path, content, rationale) — creates a diff requiring human approval`,
    `- "run_project_check" (checkName: "lint" | "test" | "build")`,
    ``,
    `Respond ONLY with valid JSON matching this schema:`,
    `{`,
    `  "agentId": "${agent.id}",`,
    `  "status": "completed" | "blocked" | "needs_review",`,
    `  "summary": "Concise summary of completed work",`,
    `  "findings": ["Key technical finding 1", "Key technical finding 2"],`,
    `  "artifacts": [`,
    `    { "title": "Artifact title", "type": "specification|design|code|report|test_result|security_audit|documentation|file_patch", "filePath": "optional/path.ts", "summary": "One line summary", "content": "Detailed concrete output" }`,
    `  ],`,
    `  "nextAgentIds": [],`,
    `  "toolRequests": [],`,
    `  "handoffMessage": "Clear handoff note for the next specialist"`,
    `}`,
  ].join('\n');

  try {
    const completion = await runCoarenaCompletion({
      model: agent.modelOverride,
      systemPrompt: `${agent.systemPrompt}\nAlways respond with valid JSON matching the requested schema.`,
      userPrompt,
      expectJson: true,
      temperature: 0.3,
      maxTokens: 1800,
    });

    const result = parseAgentResult(completion.text, agent.id);

    // Update agent metrics
    mutateStore((s) => {
      const a = s.agents.find((x) => x.id === agent.id);
      if (a) {
        a.stats.totalTokens += completion.usage.totalTokens;
        a.stats.lastRequestId = completion.requestId;
        a.stats.avgLatencyMs =
          a.stats.avgLatencyMs > 0
            ? Math.round((a.stats.avgLatencyMs + completion.latencyMs) / 2)
            : completion.latencyMs;
      }
    });

    // Execute any controlled tool requests from the agent
    let checkFailedReason: string | null = null;
    for (const tr of result.toolRequests.slice(0, 3)) {
      if (tr.tool === 'read_workspace_file' && tr.path) {
        try {
          const read = readWorkspaceFile(tr.path);
          recordToolCall({
            taskId,
            agentId: agent.id,
            tool: 'read_workspace_file',
            args: { path: tr.path },
            status: 'executed',
            output: `Read ${read.size} bytes from ${read.path}`,
            completedAt: new Date().toISOString(),
          });
        } catch (toolErr: unknown) {
          recordToolCall({
            taskId,
            agentId: agent.id,
            tool: 'read_workspace_file',
            args: { path: tr.path },
            status: 'failed',
            error: toolErr instanceof Error ? toolErr.message : 'Read failed',
            completedAt: new Date().toISOString(),
          });
        }
      } else if (
        (tr.tool === 'propose_file_modify' || tr.tool === 'propose_file_create') &&
        tr.path &&
        typeof tr.content === 'string'
      ) {
        try {
          proposeWorkspaceFileChange({
            relativePath: tr.path,
            proposedContent: tr.content,
            summary: tr.rationale || result.summary,
            agentId: agent.id,
            taskId,
            stepId,
          });
        } catch (toolErr: unknown) {
          recordToolCall({
            taskId,
            agentId: agent.id,
            tool: tr.tool,
            args: { path: tr.path },
            status: 'failed',
            error: toolErr instanceof Error ? toolErr.message : 'Proposal rejected',
            completedAt: new Date().toISOString(),
          });
        }
      } else if (tr.tool === 'run_project_check' && tr.checkName) {
        const checkRes = await runPermittedWorkspaceCheck(tr.checkName, agent.id, taskId);
        if (!checkRes.passed) {
          checkFailedReason = `Permitted check "npm run ${tr.checkName}" failed (exit ${checkRes.exitCode}): ${checkRes.stderr || checkRes.stdout}`;
        }
      }
    }

    // Also run any step-mandated permitted QA/DevOps check
    if (step.requiresCheck && step.requiresCheck !== 'none') {
      updateAgentState(agent.id, {
        status: 'Reviewing',
        currentActivity: `Running permitted check: npm run ${step.requiresCheck}`,
        progress: 75,
      });
      const checkRes = await runPermittedWorkspaceCheck(step.requiresCheck, agent.id, taskId);
      recordArtifact({
        taskId,
        agentId: agent.id,
        title: `Check Output: npm run ${step.requiresCheck}`,
        type: 'test_result',
        summary: checkRes.passed
          ? `Passed in ${checkRes.durationMs}ms`
          : `Failed with exit code ${checkRes.exitCode}`,
        content: [
          `Command: ${checkRes.command}`,
          `Status: ${checkRes.passed ? 'PASSED' : 'FAILED'}`,
          `Duration: ${checkRes.durationMs}ms`,
          ``,
          `STDOUT:`,
          checkRes.stdout || '(empty)',
          ``,
          `STDERR:`,
          checkRes.stderr || '(empty)',
        ].join('\n'),
        providerRequestId: completion.requestId ?? undefined,
      });
      if (!checkRes.passed) {
        checkFailedReason = `Required check "${checkRes.command}" failed (exit ${checkRes.exitCode}). Completion blocked until corrected.`;
      }
    }

    if (checkFailedReason) {
      updateStepPatch(taskId, stepId, {
        status: 'failed',
        error: checkFailedReason,
        providerRequestId: completion.requestId ?? undefined,
        modelUsed: completion.model,
      });
      updateAgentState(agent.id, {
        status: 'Blocked',
        currentActivity: checkFailedReason.slice(0, 120),
      });
      recordAgentMessage({
        taskId,
        agentId: agent.id,
        role: 'error',
        content: checkFailedReason,
        providerRequestId: completion.requestId ?? undefined,
        modelUsed: completion.model,
      });
      recordAndBroadcastEvent({
        type: 'agent_failed',
        agentId: agent.id,
        taskId,
        error: checkFailedReason,
      });
      return;
    }

    // Persist produced artifacts
    const createdArtifacts = (
      result.artifacts.length > 0
        ? result.artifacts
        : [
            {
              title: `${step.title} — Deliverable`,
              type: 'report' as const,
              summary: result.summary,
              content: [result.summary, ...result.findings.map((f) => `- ${f}`)].join('\n'),
            },
          ]
    ).map((a) =>
      recordArtifact({
        taskId,
        agentId: agent.id,
        title: a.title,
        type: a.type,
        filePath: a.filePath,
        summary: a.summary || result.summary,
        content: a.content,
        providerRequestId: completion.requestId ?? undefined,
      }),
    );

    for (const art of createdArtifacts) {
      recordAndBroadcastEvent({
        type: 'artifact_created',
        agentId: agent.id,
        taskId,
        artifactId: art.id,
        title: art.title,
      });
    }

    recordAgentMessage({
      taskId,
      agentId: agent.id,
      role: 'agent',
      content: result.summary,
      providerRequestId: completion.requestId ?? undefined,
      modelUsed: completion.model,
    });

    // Physical handoff events to actual downstream agents in the DAG
    const freshTask = getTask(taskId);
    const downstreamIds = freshTask?.plan
      ? getDownstreamStepAgents(freshTask.plan.steps, stepId)
      : [];
    const handoffTargets = downstreamIds.length > 0 ? downstreamIds : ['agent-manager'];
    const primaryArtifact = createdArtifacts[0];

    for (const targetId of handoffTargets) {
      if (targetId === agent.id) continue;
      updateAgentState(agent.id, {
        status: 'Handover',
        currentActivity: `Delivering ${primaryArtifact.title}`,
        progress: 92,
      });
      recordAndBroadcastEvent({
        type: 'handoff_started',
        from: agent.id,
        to: targetId,
        taskId,
        artifactId: primaryArtifact.id,
        title: primaryArtifact.title,
      });

      recordAgentMessage({
        taskId,
        agentId: agent.id,
        toAgentId: targetId,
        role: 'handoff',
        content:
          result.handoffMessage ||
          `Transferred "${primaryArtifact.title}" to ${getAgent(targetId)?.name || targetId}.`,
        providerRequestId: completion.requestId ?? undefined,
        modelUsed: completion.model,
      });

      await delay(1400);

      recordAndBroadcastEvent({
        type: 'handoff_completed',
        from: agent.id,
        to: targetId,
        taskId,
        artifactId: primaryArtifact.id,
      });

      mutateStore((s) => {
        const a = s.agents.find((x) => x.id === agent.id);
        if (a) a.stats.handoffsSent += 1;
      });
    }

    updateStepPatch(taskId, stepId, {
      status: 'completed',
      completedAt: new Date().toISOString(),
      summary: result.summary,
      findings: result.findings,
      providerRequestId: completion.requestId ?? undefined,
      modelUsed: completion.model,
      tokenUsage: completion.usage,
    });

    mutateStore((s) => {
      const a = s.agents.find((x) => x.id === agent.id);
      if (a) {
        a.stats.tasksCompleted += 1;
      }
    });

    updateAgentState(agent.id, {
      status: 'Completed',
      currentActivity: `Completed: ${step.title}`,
      progress: 100,
    });
    recordAndBroadcastEvent({ type: 'agent_completed', agentId: agent.id, taskId });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Agent step failed';
    const currentStep = getTask(taskId)?.plan?.steps.find((s) => s.id === stepId);
    const retries = (currentStep?.retryCount || 0) + 1;

    updateStepPatch(taskId, stepId, {
      status: 'failed',
      error: message,
      retryCount: retries,
    });
    updateAgentState(agent.id, {
      status: 'Blocked',
      currentActivity: `Error: ${message.slice(0, 100)}`,
    });
    recordAgentMessage({
      taskId,
      agentId: agent.id,
      role: 'error',
      content: `Step "${step.title}" failed (attempt ${retries}/${MAX_STEP_RETRIES + 1}): ${message}`,
    });
    recordAndBroadcastEvent({
      type: 'agent_failed',
      agentId: agent.id,
      taskId,
      error: message,
    });
  }
}

async function finalizeTaskReport(taskId: string): Promise<void> {
  const store = loadStore();
  const task = store.tasks.find((t) => t.id === taskId);
  if (!task || !task.plan) return;

  const manager = store.agents.find((a) => a.id === 'agent-manager') || store.agents[0];
  updateAgentState(manager.id, {
    status: 'Reviewing',
    currentTaskId: taskId,
    currentActivity: 'Compiling final executive report',
    progress: 90,
  });

  const stepDigest = task.plan.steps
    .map((s) => `- ${s.title} (${s.agentId}): ${s.summary || 'Completed'}`)
    .join('\n');

  let finalReport = `Task "${task.title}" completed across ${task.plan.steps.length} specialist stages:\n\n${stepDigest}`;
  let reqId: string | undefined;
  let modelUsed: string | undefined;

  try {
    const completion = await runCoarenaCompletion({
      model: manager.modelOverride,
      systemPrompt: manager.systemPrompt,
      userPrompt: `Write a crisp executive completion report (4-6 bullet points, plain Markdown) summarizing the completed multi-agent work for "${task.title}":\n${stepDigest}`,
      expectJson: false,
      temperature: 0.2,
      maxTokens: 700,
    });
    finalReport = completion.text;
    reqId = completion.requestId ?? undefined;
    modelUsed = completion.model;
  } catch {
    // Keep synthesized step digest if final summary call fails transiently
  }

  recordArtifact({
    taskId,
    agentId: manager.id,
    title: 'Final Completion Report',
    type: 'report',
    summary: `Executive summary for ${task.title}`,
    content: finalReport,
    providerRequestId: reqId,
  });

  recordAgentMessage({
    taskId,
    agentId: manager.id,
    role: 'agent',
    content: finalReport,
    providerRequestId: reqId,
    modelUsed,
  });

  setTaskPatch(taskId, {
    status: 'completed',
    progress: 100,
    currentStage: 'Completed — Final report ready',
    finalReport,
    completedAt: new Date().toISOString(),
  });

  for (const agentId of task.assignedAgentIds) {
    updateAgentState(agentId, {
      status: 'Completed',
      currentActivity: 'Task completed',
      progress: 100,
    });
  }

  recordAndBroadcastEvent({ type: 'task_completed', taskId });
}

/**
 * Replays a completed task's recorded step & handoff sequence through the live SSE bus
 * so operators can visually inspect any historical execution in the 3D office without faking API calls.
 */
export function replayRecordedTaskIn3D(taskId: string): { ok: boolean; error?: string } {
  const task = getTask(taskId);
  if (!task || !task.plan || task.plan.steps.length === 0) {
    return { ok: false, error: 'Task has no recorded execution plan to replay.' };
  }

  if (!globalForOrchestrator.__replayTimers) {
    globalForOrchestrator.__replayTimers = new Map();
  }
  const existing = globalForOrchestrator.__replayTimers.get(taskId);
  if (existing) {
    existing.forEach((t) => clearTimeout(t));
  }

  const timers: NodeJS.Timeout[] = [];
  let cursorMs = 0;

  const schedule = (delayMs: number, fn: () => void) => {
    cursorMs += delayMs;
    const handle = setTimeout(fn, cursorMs);
    timers.push(handle);
  };

  schedule(50, () => {
    updateAgentState('agent-manager', {
      status: 'Planning',
      currentTaskId: taskId,
      currentActivity: `Replaying plan: ${task.title}`,
      progress: 40,
    });
    recordAndBroadcastEvent({ type: 'plan_created', taskId, stepCount: task.plan!.steps.length });
  });

  const steps = task.plan.steps;
  steps.forEach((step, idx) => {
    const prevAgent = idx === 0 ? 'agent-manager' : steps[idx - 1].agentId;
    const nextAgent = step.agentId;

    schedule(idx === 0 ? 500 : 1800, () => {
      updateAgentState(prevAgent, {
        status: 'Handover',
        currentActivity: `Handing off to ${getAgent(nextAgent)?.shortTitle || nextAgent}`,
      });
      recordAndBroadcastEvent({
        type: 'handoff_started',
        from: prevAgent,
        to: nextAgent,
        taskId,
        artifactId: `replay-${step.id}`,
        title: step.title,
      });
    });

    schedule(2600, () => {
      recordAndBroadcastEvent({
        type: 'handoff_completed',
        from: prevAgent,
        to: nextAgent,
        taskId,
        artifactId: `replay-${step.id}`,
      });
      updateAgentState(prevAgent, { status: 'Idle', currentActivity: 'Standing by', progress: 100 });
      updateAgentState(nextAgent, {
        status: 'Working',
        currentTaskId: taskId,
        currentObjective: step.objective,
        currentActivity: step.title,
        progress: 65,
      });
      recordAndBroadcastEvent({
        type: 'agent_working',
        agentId: nextAgent,
        taskId,
        activity: step.title,
        progress: 65,
      });
    });

    schedule(2000, () => {
      updateAgentState(nextAgent, {
        status: 'Completed',
        currentActivity: `Finished: ${step.title}`,
        progress: 100,
      });
      recordAndBroadcastEvent({ type: 'agent_completed', agentId: nextAgent, taskId });
    });
  });

  schedule(1200, () => {
    recordAndBroadcastEvent({ type: 'task_completed', taskId });
    for (const s of steps) {
      updateAgentState(s.agentId, { status: 'Completed', currentActivity: 'Celebration' });
    }
    updateAgentState('agent-manager', { status: 'Completed', currentActivity: 'Replay complete' });
  });

  schedule(3000, () => {
    for (const a of loadStore().agents) {
      updateAgentState(a.id, { status: 'Idle', currentActivity: 'Standing by', progress: 0 });
    }
  });

  globalForOrchestrator.__replayTimers.set(taskId, timers);
  return { ok: true };
}
