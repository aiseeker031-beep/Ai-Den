import { z } from 'zod';

export type AgentStatus =
  | 'Idle'
  | 'Planning'
  | 'Working'
  | 'Reviewing'
  | 'Walking'
  | 'Handover'
  | 'Blocked'
  | 'Completed';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export type TaskStatus =
  | 'queued'
  | 'planning'
  | 'in_progress'
  | 'awaiting_approval'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type PlanStepStatus =
  | 'pending'
  | 'running'
  | 'awaiting_approval'
  | 'completed'
  | 'failed'
  | 'skipped';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AgentAppearance {
  skinTone: string;
  hairColor: string;
  outfitPrimary: string;
  outfitSecondary: string;
  accessory: 'glasses' | 'headset' | 'visor' | 'badge' | 'tablet' | 'none';
  hairStyle: 'short' | 'bob' | 'slick' | 'bun' | 'curly';
}

export interface OfficeZone {
  id: string;
  label: string;
  deskPosition: Vec3;
  chairPosition: Vec3;
  standPosition: Vec3;
  doorPosition: Vec3;
  facingAngle: number; // radians around Y
  roomBounds: { x: number; z: number; width: number; depth: number };
  screenTheme:
    | 'orchestrator'
    | 'roadmap'
    | 'research'
    | 'design'
    | 'frontend'
    | 'backend'
    | 'qa'
    | 'security'
    | 'devops'
    | 'docs';
}

export interface AgentConfig {
  id: string;
  name: string;
  role: string;
  shortTitle: string;
  department: string;
  accentColor: string;
  systemPrompt: string;
  skills: string[];
  enabled: boolean;
  modelOverride?: string | null;
  status: AgentStatus;
  currentTaskId?: string | null;
  currentObjective?: string | null;
  currentActivity?: string | null;
  progress: number; // 0..100
  appearance: AgentAppearance;
  office: OfficeZone;
  stats: {
    tasksCompleted: number;
    artifactsProduced: number;
    handoffsSent: number;
    totalTokens: number;
    lastRequestId?: string | null;
    avgLatencyMs: number;
  };
}

export const ArtifactSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  type: z.enum([
    'specification',
    'design',
    'code',
    'report',
    'test_result',
    'security_audit',
    'documentation',
    'file_patch',
  ]),
  filePath: z.string().optional(),
  content: z.string(),
  summary: z.string().optional(),
});

export const ToolRequestSchema = z.object({
  tool: z.enum([
    'list_workspace_files',
    'read_workspace_file',
    'propose_file_create',
    'propose_file_modify',
    'run_project_check',
  ]),
  path: z.string().optional(),
  content: z.string().optional(),
  checkName: z.enum(['lint', 'test', 'build']).optional(),
  rationale: z.string().optional(),
});

export const AgentResultSchema = z.object({
  agentId: z.string(),
  status: z.enum(['completed', 'blocked', 'needs_review']),
  summary: z.string().min(1),
  findings: z.array(z.string()).default([]),
  artifacts: z.array(ArtifactSchema).default([]),
  nextAgentIds: z.array(z.string()).default([]),
  toolRequests: z.array(ToolRequestSchema).default([]),
  handoffMessage: z.string().default(''),
});

export type AgentResult = z.infer<typeof AgentResultSchema>;

export const PlanStepSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  agentId: z.string(),
  objective: z.string().min(1),
  dependsOn: z.array(z.string()).default([]),
  expectedOutputs: z.array(z.string()).default([]),
  requiresCheck: z.enum(['none', 'lint', 'test', 'build']).default('none'),
});

export const OrchestratorPlanSchema = z.object({
  summary: z.string().min(1),
  steps: z.array(PlanStepSchema).min(1).max(10),
});

export interface ExecutionStep {
  id: string;
  title: string;
  agentId: string;
  objective: string;
  dependsOn: string[];
  expectedOutputs: string[];
  requiresCheck: 'none' | 'lint' | 'test' | 'build';
  status: PlanStepStatus;
  startedAt?: string;
  completedAt?: string;
  summary?: string;
  findings?: string[];
  error?: string;
  retryCount: number;
  providerRequestId?: string;
  modelUsed?: string;
  tokenUsage?: { promptTokens: number; completionTokens: number; totalTokens: number };
}

export interface ExecutionPlan {
  id: string;
  taskId: string;
  summary: string;
  steps: ExecutionStep[];
  createdAt: string;
}

export interface ArtifactRecord {
  id: string;
  taskId: string;
  agentId: string;
  title: string;
  type: z.infer<typeof ArtifactSchema>['type'];
  filePath?: string;
  content: string;
  summary: string;
  createdAt: string;
  providerRequestId?: string;
}

export interface AgentMessage {
  id: string;
  taskId: string;
  agentId: string;
  toAgentId?: string;
  role: 'system' | 'agent' | 'handoff' | 'review' | 'error';
  content: string;
  createdAt: string;
  providerRequestId?: string;
  modelUsed?: string;
  rating?: 'up' | 'down' | null;
}

export interface ToolCallRecord {
  id: string;
  taskId?: string;
  agentId: string;
  tool: string;
  args: Record<string, unknown>;
  status: 'executed' | 'pending_approval' | 'approved' | 'rejected' | 'failed';
  output?: string;
  error?: string;
  createdAt: string;
  completedAt?: string;
}

export interface ApprovalRequest {
  id: string;
  taskId?: string;
  stepId?: string;
  agentId: string;
  actionType: 'file_create' | 'file_modify' | 'run_check';
  title: string;
  description: string;
  filePath?: string;
  originalContent?: string;
  proposedContent?: string;
  diff?: string;
  checkName?: 'lint' | 'test' | 'build';
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface FeedbackRecord {
  id: string;
  requestId: string;
  taskId?: string;
  agentId?: string;
  messageId?: string;
  rating: 'up' | 'down';
  submittedToProvider: boolean;
  providerStatus?: string;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  workspaceSubdir: string;
  allowedChecks: Array<'lint' | 'test' | 'build'>;
  createdAt: string;
  updatedAt: string;
}

export interface TaskRecord {
  id: string;
  projectId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  assignedAgentIds: string[];
  progress: number;
  currentStage: string;
  plan?: ExecutionPlan;
  finalReport?: string;
  error?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  isReferenceReplay?: boolean;
}

export interface CoarenaModel {
  id: string;
  name: string;
  ownedBy?: string;
  isFree: boolean;
  promptPrice?: number | null;
  completionPrice?: number | null;
  contextLength?: number | null;
  capabilities: {
    chat: boolean;
    jsonMode: boolean;
    tools: boolean;
    vision: boolean;
  };
  rawPricing?: unknown;
}

export interface AppSettings {
  globalModel: string;
  maxConcurrency: number;
  requireApprovalForWrites: boolean;
  allowedChecks: Array<'lint' | 'test' | 'build'>;
  renderQuality: 'high' | 'balanced' | 'low';
  reducedMotion: boolean;
  prefer2DFallback: boolean;
  activeProjectId: string;
}

export type WorkforceEvent =
  | { id: string; timestamp: string; type: 'task_created'; taskId: string; title?: string }
  | { id: string; timestamp: string; type: 'plan_created'; taskId: string; stepCount?: number }
  | { id: string; timestamp: string; type: 'agent_assigned'; agentId: string; taskId: string; objective?: string }
  | { id: string; timestamp: string; type: 'agent_started'; agentId: string; taskId?: string }
  | { id: string; timestamp: string; type: 'agent_working'; agentId: string; taskId?: string; activity: string; progress?: number }
  | { id: string; timestamp: string; type: 'artifact_created'; agentId: string; taskId?: string; artifactId: string; title?: string }
  | { id: string; timestamp: string; type: 'handoff_started'; from: string; to: string; taskId?: string; artifactId: string; title?: string }
  | { id: string; timestamp: string; type: 'handoff_completed'; from: string; to: string; taskId?: string; artifactId: string }
  | { id: string; timestamp: string; type: 'approval_required'; agentId: string; taskId?: string; approvalId: string; title?: string }
  | { id: string; timestamp: string; type: 'approval_resolved'; approvalId: string; status: 'approved' | 'rejected'; taskId?: string }
  | { id: string; timestamp: string; type: 'tool_executed'; agentId: string; taskId?: string; tool: string; status: string; summary?: string }
  | { id: string; timestamp: string; type: 'agent_completed'; agentId: string; taskId?: string }
  | { id: string; timestamp: string; type: 'agent_failed'; agentId: string; taskId?: string; error: string }
  | { id: string; timestamp: string; type: 'task_completed'; taskId: string }
  | { id: string; timestamp: string; type: 'task_failed'; taskId: string; error?: string }
  | { id: string; timestamp: string; type: 'task_status_changed'; taskId: string; status: TaskStatus };

export interface PersistedStore {
  version: number;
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
}
