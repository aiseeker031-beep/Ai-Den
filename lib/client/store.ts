import { create } from 'zustand';
import type {
  AgentConfig,
  AgentMessage,
  AppSettings,
  ApprovalRequest,
  ArtifactRecord,
  CoarenaModel,
  FeedbackRecord,
  ProjectRecord,
  TaskPriority,
  TaskRecord,
  ToolCallRecord,
  WorkforceEvent,
} from '@/lib/types';

export type NavSection =
  | 'office'
  | 'overview'
  | 'tasks'
  | 'agents'
  | 'projects'
  | 'artifacts'
  | 'history'
  | 'models'
  | 'settings';

export type CameraMode =
  | 'overview'
  | 'topDown'
  | 'cinematic'
  | 'followAgent'
  | 'followTask'
  | 'focusOffice';

export interface ActiveHandoffVisual {
  id: string;
  fromAgentId: string;
  toAgentId: string;
  artifactId: string;
  title: string;
  startedAt: number;
  completed: boolean;
}

export interface ProviderStatusClient {
  configured: boolean;
  connected: boolean;
  baseUrl: string;
  selectedModel: string;
  preferredModel: string;
  availableModelsCount: number;
  freeModelsCount: number;
  lastCheckedAt: string | null;
  error?: string;
}

interface WorkforceState {
  loading: boolean;
  initialized: boolean;
  sseConnected: boolean;
  activeNav: NavSection;
  selectedAgentId: string;
  selectedTaskId: string | null;
  viewMode: '3d' | '2d';
  cameraMode: CameraMode;
  cameraNonce: number;
  focusOfficeAgentId: string | null;
  playbackPaused: boolean;
  sidebarCollapsed: boolean;
  inspectorCollapsed: boolean;
  consoleCollapsed: boolean;
  composerOpen: boolean;

  settings: AppSettings;
  projects: ProjectRecord[];
  agents: AgentConfig[];
  tasks: TaskRecord[];
  artifacts: ArtifactRecord[];
  messages: AgentMessage[];
  toolCalls: ToolCallRecord[];
  approvals: ApprovalRequest[];
  feedback: FeedbackRecord[];
  events: WorkforceEvent[];
  models: CoarenaModel[];
  providerStatus: ProviderStatusClient;
  activeHandoffs: ActiveHandoffVisual[];
  lastCelebrationAt: number;

  // Actions
  setActiveNav: (nav: NavSection) => void;
  selectAgent: (agentId: string) => void;
  selectTask: (taskId: string | null) => void;
  setViewMode: (mode: '3d' | '2d') => void;
  setCameraMode: (mode: CameraMode, focusAgentId?: string | null) => void;
  resetCamera: () => void;
  togglePlaybackPaused: () => void;
  toggleSidebar: () => void;
  toggleInspector: () => void;
  toggleConsole: () => void;
  setComposerOpen: (open: boolean) => void;
  setSseConnected: (connected: boolean) => void;

  hydrate: () => Promise<void>;
  refreshModels: () => Promise<void>;
  selectGlobalModel: (modelId: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  submitTask: (payload: {
    title: string;
    description: string;
    priority: TaskPriority;
    projectId?: string;
  }) => Promise<{ ok: boolean; task?: TaskRecord; error?: string }>;
  controlTask: (
    taskId: string,
    payload:
      | { action: 'start' | 'pause' | 'resume' | 'cancel' | 'replay_3d' }
      | { action: 'retry' | 'simulate_failure'; stepId?: string }
      | { action: 'reassign'; stepId: string; agentId: string },
  ) => Promise<{ ok: boolean; error?: string }>;
  updateAgent: (
    agentId: string,
    patch: Partial<Pick<AgentConfig, 'name' | 'role' | 'systemPrompt' | 'accentColor' | 'enabled' | 'modelOverride' | 'skills'>>,
  ) => Promise<{ ok: boolean; error?: string }>;
  addAgent: (payload: {
    name: string;
    role: string;
    shortTitle: string;
    department: string;
    accentColor: string;
    systemPrompt: string;
    skills: string[];
    modelOverride?: string | null;
  }) => Promise<{ ok: boolean; error?: string }>;
  removeAgent: (agentId: string) => Promise<{ ok: boolean; error?: string }>;
  decideApproval: (
    approvalId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  sendFeedback: (payload: {
    requestId: string;
    rating: 'up' | 'down';
    taskId?: string;
    agentId?: string;
    messageId?: string;
  }) => Promise<{ ok: boolean; statusText?: string; error?: string }>;
  applyLiveEvent: (event: WorkforceEvent) => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  globalModel: 'deepseek-v4-1-flash-1017',
  maxConcurrency: 2,
  requireApprovalForWrites: true,
  allowedChecks: ['lint', 'test', 'build'],
  renderQuality: 'high',
  reducedMotion: false,
  prefer2DFallback: false,
  activeProjectId: 'proj-workspace-default',
};

const DEFAULT_PROVIDER_STATUS: ProviderStatusClient = {
  configured: false,
  connected: false,
  baseUrl: 'https://coarena.ai/api/v1',
  selectedModel: 'deepseek-v4-1-flash-1017',
  preferredModel: 'deepseek-v4-1-flash-1017',
  availableModelsCount: 0,
  freeModelsCount: 0,
  lastCheckedAt: null,
};

let refreshDebounceTimer: ReturnType<typeof setTimeout> | null = null;

export const useWorkforceStore = create<WorkforceState>((set, get) => ({
  loading: true,
  initialized: false,
  sseConnected: false,
  activeNav: 'office',
  selectedAgentId: 'agent-manager',
  selectedTaskId: null,
  viewMode: '3d',
  cameraMode: 'overview',
  cameraNonce: 0,
  focusOfficeAgentId: null,
  playbackPaused: false,
  sidebarCollapsed: false,
  inspectorCollapsed: false,
  consoleCollapsed: false,
  composerOpen: false,

  settings: DEFAULT_SETTINGS,
  projects: [],
  agents: [],
  tasks: [],
  artifacts: [],
  messages: [],
  toolCalls: [],
  approvals: [],
  feedback: [],
  events: [],
  models: [],
  providerStatus: DEFAULT_PROVIDER_STATUS,
  activeHandoffs: [],
  lastCelebrationAt: 0,

  setActiveNav: (nav) => set({ activeNav: nav }),
  selectAgent: (agentId) => set({ selectedAgentId: agentId }),
  selectTask: (taskId) => set({ selectedTaskId: taskId }),
  setViewMode: (mode) => set({ viewMode: mode }),
  setCameraMode: (mode, focusAgentId = null) =>
    set((s) => ({
      cameraMode: mode,
      focusOfficeAgentId: focusAgentId ?? s.focusOfficeAgentId,
      cameraNonce: s.cameraNonce + 1,
    })),
  resetCamera: () =>
    set((s) => ({
      cameraMode: 'overview',
      focusOfficeAgentId: null,
      cameraNonce: s.cameraNonce + 1,
    })),
  togglePlaybackPaused: () => set((s) => ({ playbackPaused: !s.playbackPaused })),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  toggleInspector: () => set((s) => ({ inspectorCollapsed: !s.inspectorCollapsed })),
  toggleConsole: () => set((s) => ({ consoleCollapsed: !s.consoleCollapsed })),
  setComposerOpen: (open) => set({ composerOpen: open }),
  setSseConnected: (connected) => set({ sseConnected: connected }),

  hydrate: async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const store = data.store;
      set((prev) => ({
        loading: false,
        initialized: true,
        settings: store.settings,
        projects: store.projects,
        agents: store.agents,
        tasks: store.tasks,
        artifacts: store.artifacts,
        messages: store.messages,
        toolCalls: store.toolCalls,
        approvals: store.approvals,
        feedback: store.feedback,
        events: store.events,
        models: data.models || [],
        providerStatus: data.providerStatus || prev.providerStatus,
        viewMode: store.settings.prefer2DFallback ? '2d' : prev.viewMode,
        selectedTaskId: prev.selectedTaskId ?? store.tasks[0]?.id ?? null,
      }));
    } catch {
      set({ loading: false });
    }
  },

  refreshModels: async () => {
    const res = await fetch('/api/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'refresh' }),
    });
    if (res.ok) {
      const data = await res.json();
      set({ models: data.models || [], providerStatus: data.status });
    }
  },

  selectGlobalModel: async (modelId) => {
    const res = await fetch('/api/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'select', modelId }),
    });
    if (res.ok) {
      const data = await res.json();
      set((s) => ({
        settings: data.settings || { ...s.settings, globalModel: modelId },
        models: data.models || s.models,
        providerStatus: data.status || s.providerStatus,
      }));
    }
  },

  updateSettings: async (patch) => {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      set((s) => ({
        settings: data.settings,
        viewMode:
          typeof patch.prefer2DFallback === 'boolean'
            ? patch.prefer2DFallback
              ? '2d'
              : '3d'
            : s.viewMode,
      }));
    }
  },

  submitTask: async (payload) => {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, autoStart: true }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to submit task' };
    }
    set({ selectedTaskId: data.task.id, composerOpen: false });
    await get().hydrate();
    return { ok: true, task: data.task };
  },

  controlTask: async (taskId, payload) => {
    const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Action failed' };
    }
    await get().hydrate();
    return { ok: true };
  },

  updateAgent: async (agentId, patch) => {
    const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to update agent' };
    }
    await get().hydrate();
    return { ok: true };
  },

  addAgent: async (payload) => {
    const res = await fetch('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to create agent' };
    }
    await get().hydrate();
    return { ok: true };
  },

  removeAgent: async (agentId) => {
    const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to remove agent' };
    }
    await get().hydrate();
    return { ok: true };
  },

  decideApproval: async (approvalId, decision, note) => {
    const res = await fetch(`/api/approvals/${encodeURIComponent(approvalId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, note }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to update approval' };
    }
    await get().hydrate();
    return { ok: true };
  },

  sendFeedback: async (payload) => {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Feedback failed' };
    }
    await get().hydrate();
    return { ok: true, statusText: data.providerResult?.statusText };
  },

  applyLiveEvent: (event) => {
    set((s) => {
      const exists = s.events.some((e) => e.id === event.id);
      const nextEvents = exists ? s.events : [...s.events.slice(-299), event];
      let nextHandoffs = s.activeHandoffs;
      let nextCelebration = s.lastCelebrationAt;
      let nextAgents = s.agents;

      if (event.type === 'handoff_started') {
        nextHandoffs = [
          ...s.activeHandoffs.filter((h) => !h.completed && Date.now() - h.startedAt < 18_000),
          {
            id: `${event.from}-${event.to}-${event.artifactId}`,
            fromAgentId: event.from,
            toAgentId: event.to,
            artifactId: event.artifactId,
            title: event.title || 'Artifact Transfer',
            startedAt: Date.now(),
            completed: false,
          },
        ];
        nextAgents = s.agents.map((a) =>
          a.id === event.from
            ? { ...a, status: 'Handover', currentActivity: `Delivering ${event.title || 'artifact'}` }
            : a,
        );
      } else if (event.type === 'handoff_completed') {
        nextHandoffs = s.activeHandoffs.map((h) =>
          h.fromAgentId === event.from && h.toAgentId === event.to && h.artifactId === event.artifactId
            ? { ...h, completed: true }
            : h,
        );
      } else if (event.type === 'agent_working') {
        nextAgents = s.agents.map((a) =>
          a.id === event.agentId
            ? {
                ...a,
                status: 'Working',
                currentActivity: event.activity,
                progress: event.progress ?? a.progress,
              }
            : a,
        );
      } else if (event.type === 'agent_completed') {
        nextAgents = s.agents.map((a) =>
          a.id === event.agentId ? { ...a, status: 'Completed', progress: 100 } : a,
        );
      } else if (event.type === 'agent_failed') {
        nextAgents = s.agents.map((a) =>
          a.id === event.agentId
            ? { ...a, status: 'Blocked', currentActivity: event.error }
            : a,
        );
      } else if (event.type === 'task_completed') {
        nextCelebration = Date.now();
      }

      return {
        events: nextEvents,
        activeHandoffs: nextHandoffs,
        lastCelebrationAt: nextCelebration,
        agents: nextAgents,
      };
    });

    // Debounced full snapshot sync so tasks/artifacts/messages stay exact with server persistence
    if (refreshDebounceTimer) clearTimeout(refreshDebounceTimer);
    refreshDebounceTimer = setTimeout(() => {
      void get().hydrate();
    }, 320);
  },
}));
