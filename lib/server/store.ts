import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AgentConfig,
  AgentMessage,
  AppSettings,
  ApprovalRequest,
  ArtifactRecord,
  FeedbackRecord,
  PersistedStore,
  ProjectRecord,
  TaskRecord,
  ToolCallRecord,
  WorkforceEvent,
} from '../types';
import {
  DEFAULT_AGENTS,
  DEFAULT_PROJECTS,
  createReferenceHistorySeed,
} from '../default-workforce';
import { broadcastWorkforceEvent } from './event-bus';

const STORE_VERSION = 1;
const MAX_STORED_EVENTS = 400;

function getDataDir(): string {
  const configured = process.env.AGENT_HQ_DATA_DIR || './data';
  return path.resolve(process.cwd(), configured);
}

export function getStoreFilePath(): string {
  return path.join(getDataDir(), 'agent-hq-store.json');
}

function createInitialStore(): PersistedStore {
  const seed = createReferenceHistorySeed();
  return {
    version: STORE_VERSION,
    settings: {
      globalModel: process.env.COARENA_DEFAULT_MODEL || 'deepseek-v4-1-flash-1017',
      maxConcurrency: Number(process.env.AGENT_HQ_MAX_CONCURRENCY) || 2,
      requireApprovalForWrites: true,
      allowedChecks: ['lint', 'test', 'build'],
      renderQuality: 'high',
      reducedMotion: false,
      prefer2DFallback: false,
      activeProjectId: DEFAULT_PROJECTS[0].id,
    },
    projects: structuredClone(DEFAULT_PROJECTS),
    agents: structuredClone(DEFAULT_AGENTS),
    tasks: seed.tasks,
    artifacts: seed.artifacts,
    messages: seed.messages,
    toolCalls: [],
    approvals: [],
    feedback: [],
    events: seed.events,
  };
}

const globalForStore = globalThis as unknown as {
  __agentHqStore?: PersistedStore;
  __agentHqStoreLoadedPath?: string;
};

function recoverInterruptedRuns(store: PersistedStore): boolean {
  let mutated = false;
  for (const task of store.tasks) {
    if (task.status === 'planning' || task.status === 'in_progress') {
      task.status = 'paused';
      task.currentStage = 'Interrupted by server restart — ready to resume';
      mutated = true;
    }
  }
  for (const agent of store.agents) {
    if (agent.status !== 'Idle' && agent.status !== 'Completed' && agent.status !== 'Blocked') {
      agent.status = 'Idle';
      agent.currentActivity = 'Standing by after restart';
      mutated = true;
    }
  }
  return mutated;
}

export function loadStore(): PersistedStore {
  const filePath = getStoreFilePath();
  if (globalForStore.__agentHqStore && globalForStore.__agentHqStoreLoadedPath === filePath) {
    return globalForStore.__agentHqStore;
  }

  let store: PersistedStore;
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as PersistedStore;
      if (parsed && Array.isArray(parsed.agents) && Array.isArray(parsed.tasks)) {
        store = parsed;
        if (recoverInterruptedRuns(store)) {
          persistStore(store);
        }
      } else {
        store = createInitialStore();
        persistStore(store);
      }
    } else {
      store = createInitialStore();
      persistStore(store);
    }
  } catch {
    store = createInitialStore();
    persistStore(store);
  }

  globalForStore.__agentHqStore = store;
  globalForStore.__agentHqStoreLoadedPath = filePath;
  return store;
}

export function persistStore(store: PersistedStore): void {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const filePath = getStoreFilePath();
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function mutateStore<T>(fn: (store: PersistedStore) => T): T {
  const store = loadStore();
  const result = fn(store);
  persistStore(store);
  return result;
}

export function resetStoreCacheForTests(): void {
  globalForStore.__agentHqStore = undefined;
  globalForStore.__agentHqStoreLoadedPath = undefined;
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type WorkforceEventInput = DistributiveOmit<WorkforceEvent, 'id' | 'timestamp'>;

export function recordAndBroadcastEvent(input: WorkforceEventInput): WorkforceEvent {
  const event = {
    ...input,
    id: makeId('ev'),
    timestamp: new Date().toISOString(),
  } as WorkforceEvent;

  mutateStore((store) => {
    store.events.push(event);
    if (store.events.length > MAX_STORED_EVENTS) {
      store.events = store.events.slice(-MAX_STORED_EVENTS);
    }
  });

  broadcastWorkforceEvent(event);
  return event;
}

export function updateAgentState(
  agentId: string,
  patch: Partial<
    Pick<
      AgentConfig,
      | 'status'
      | 'currentTaskId'
      | 'currentObjective'
      | 'currentActivity'
      | 'progress'
      | 'enabled'
      | 'modelOverride'
      | 'name'
      | 'role'
      | 'systemPrompt'
      | 'accentColor'
      | 'skills'
    >
  >,
): AgentConfig | null {
  return mutateStore((store) => {
    const agent = store.agents.find((a) => a.id === agentId);
    if (!agent) return null;
    Object.assign(agent, patch);
    return structuredClone(agent);
  });
}

export function recordAgentMessage(msg: Omit<AgentMessage, 'id' | 'createdAt'>): AgentMessage {
  return mutateStore((store) => {
    const created: AgentMessage = {
      ...msg,
      id: makeId('msg'),
      createdAt: new Date().toISOString(),
    };
    store.messages.push(created);
    if (store.messages.length > 500) {
      store.messages = store.messages.slice(-500);
    }
    return created;
  });
}

export function recordArtifact(
  art: Omit<ArtifactRecord, 'id' | 'createdAt'>,
): ArtifactRecord {
  return mutateStore((store) => {
    const created: ArtifactRecord = {
      ...art,
      id: makeId('art'),
      createdAt: new Date().toISOString(),
    };
    store.artifacts.unshift(created);
    const agent = store.agents.find((a) => a.id === art.agentId);
    if (agent) {
      agent.stats.artifactsProduced += 1;
    }
    return created;
  });
}

export function recordToolCall(
  tc: Omit<ToolCallRecord, 'id' | 'createdAt'>,
): ToolCallRecord {
  return mutateStore((store) => {
    const created: ToolCallRecord = {
      ...tc,
      id: makeId('tool'),
      createdAt: new Date().toISOString(),
    };
    store.toolCalls.unshift(created);
    if (store.toolCalls.length > 300) {
      store.toolCalls = store.toolCalls.slice(0, 300);
    }
    return created;
  });
}

export function createApprovalRequest(
  req: Omit<ApprovalRequest, 'id' | 'status' | 'createdAt'>,
): ApprovalRequest {
  const approval = mutateStore((store) => {
    const created: ApprovalRequest = {
      ...req,
      id: makeId('appr'),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.approvals.unshift(created);
    return created;
  });

  recordAndBroadcastEvent({
    type: 'approval_required',
    agentId: approval.agentId,
    taskId: approval.taskId,
    approvalId: approval.id,
    title: approval.title,
  });

  return approval;
}

export function recordFeedback(fb: Omit<FeedbackRecord, 'id' | 'createdAt'>): FeedbackRecord {
  return mutateStore((store) => {
    const created: FeedbackRecord = {
      ...fb,
      id: makeId('fb'),
      createdAt: new Date().toISOString(),
    };
    store.feedback.unshift(created);
    if (fb.messageId) {
      const msg = store.messages.find((m) => m.id === fb.messageId);
      if (msg) msg.rating = fb.rating;
    }
    return created;
  });
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  return mutateStore((store) => {
    store.settings = { ...store.settings, ...patch };
    return structuredClone(store.settings);
  });
}

export function createProject(input: {
  name: string;
  description: string;
  workspaceSubdir?: string;
  allowedChecks?: Array<'lint' | 'test' | 'build'>;
}): ProjectRecord {
  return mutateStore((store) => {
    const now = new Date().toISOString();
    const project: ProjectRecord = {
      id: makeId('proj'),
      name: input.name,
      description: input.description,
      workspaceSubdir: input.workspaceSubdir || '.',
      allowedChecks: input.allowedChecks || ['lint', 'test', 'build'],
      createdAt: now,
      updatedAt: now,
    };
    store.projects.push(project);
    store.settings.activeProjectId = project.id;
    return project;
  });
}

export function getPublicSnapshot(): PersistedStore {
  return structuredClone(loadStore());
}
