'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Video,
} from 'lucide-react';
import { useWorkforceStore } from '@/lib/client/store';

export default function TasksView() {
  const tasks = useWorkforceStore((s) => s.tasks);
  const agents = useWorkforceStore((s) => s.agents);
  const messages = useWorkforceStore((s) => s.messages);
  const artifacts = useWorkforceStore((s) => s.artifacts);
  const selectedTaskId = useWorkforceStore((s) => s.selectedTaskId);
  const selectTask = useWorkforceStore((s) => s.selectTask);
  const setComposerOpen = useWorkforceStore((s) => s.setComposerOpen);
  const controlTask = useWorkforceStore((s) => s.controlTask);
  const setActiveNav = useWorkforceStore((s) => s.setActiveNav);
  const setCameraMode = useWorkforceStore((s) => s.setCameraMode);
  const sendFeedback = useWorkforceStore((s) => s.sendFeedback);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedTask = tasks.find((t) => t.id === selectedTaskId) || tasks[0] || null;
  const taskMessages = selectedTask
    ? messages.filter((m) => m.taskId === selectedTask.id)
    : [];
  const taskArtifacts = selectedTask
    ? artifacts.filter((a) => a.taskId === selectedTask.id)
    : [];

  const getAgentName = (id: string) => agents.find((a) => a.id === id)?.name || id;

  const runControl = async (
    label: string,
    payload: Parameters<typeof controlTask>[1],
    switchTo3D = false,
  ) => {
    if (!selectedTask) return;
    setBusyAction(label);
    setNotice(null);
    const res = await controlTask(selectedTask.id, payload);
    setBusyAction(null);
    if (!res.ok) {
      setNotice(res.error || `${label} failed`);
    } else if (switchTo3D) {
      setActiveNav('office');
      setCameraMode('followTask');
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#0e1219] lg:flex-row">
      {/* Left Task List */}
      <div className="flex w-full shrink-0 flex-col border-b border-white/10 lg:w-80 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
          <div>
            <h1 className="font-display text-sm font-semibold text-slate-100">Workforce Tasks</h1>
            <p className="text-xs text-slate-400 tabular-nums">{tasks.length} persisted tasks</p>
          </div>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New Task
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {tasks.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No tasks yet. Create a task to deploy your AI workforce.
            </div>
          ) : (
            tasks.map((task) => {
              const active = selectedTask?.id === task.id;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => selectTask(task.id)}
                  className={`block w-full px-4 py-3.5 text-left transition-colors ${
                    active ? 'bg-[#17212c]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`font-mono font-medium uppercase ${
                        task.status === 'completed'
                          ? 'text-emerald-400'
                          : task.status === 'failed'
                            ? 'text-rose-400'
                            : task.status === 'paused' || task.status === 'awaiting_approval'
                              ? 'text-amber-400'
                              : 'text-sky-400'
                      }`}
                    >
                      {task.status.replace('_', ' ')}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">{task.progress}%</span>
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs font-medium text-slate-100">
                    {task.title}
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-400">
                    Priority: {task.priority} · {task.assignedAgentIds.length} agents
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Task Detail & Execution Timeline */}
      <div className="flex-1 overflow-y-auto p-6">
        {!selectedTask ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            Select a task to inspect its execution plan and artifacts.
          </div>
        ) : (
          <div className="mx-auto max-w-4xl space-y-6">
            {/* Header & Controls */}
            <div className="border-b border-white/10 pb-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono uppercase text-emerald-400">
                      {selectedTask.status.replace('_', ' ')}
                    </span>
                    <span>·</span>
                    <span>Priority: {selectedTask.priority}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      Created {new Date(selectedTask.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-xl font-semibold text-slate-100">
                    {selectedTask.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    {selectedTask.description}
                  </p>
                </div>
              </div>

              {selectedTask.error && (
                <div className="mt-4 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200">
                  <div className="font-semibold text-rose-300">Execution Error</div>
                  <p className="mt-1">{selectedTask.error}</p>
                </div>
              )}

              {notice && (
                <p className="mt-3 text-xs text-amber-300">{notice}</p>
              )}

              {/* Action Controls */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {(selectedTask.status === 'in_progress' || selectedTask.status === 'planning') && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void runControl('pause', { action: 'pause' })}
                    className="flex items-center gap-1.5 rounded-md border border-white/10 bg-[#151b26] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </button>
                )}

                {(selectedTask.status === 'paused' ||
                  selectedTask.status === 'queued' ||
                  selectedTask.status === 'awaiting_approval') && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void runControl('resume', { action: 'resume' })}
                    className="flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume
                  </button>
                )}

                {selectedTask.status === 'failed' && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void runControl('retry', { action: 'retry' })}
                    className="flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry Failed Step
                  </button>
                )}

                {selectedTask.status !== 'completed' && selectedTask.status !== 'cancelled' && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void runControl('cancel', { action: 'cancel' })}
                    className="flex items-center gap-1.5 rounded-md border border-white/10 bg-[#151b26] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-rose-500/50 hover:text-rose-300"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                )}

                {selectedTask.plan && selectedTask.plan.steps.length > 0 && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void runControl('replay_3d', { action: 'replay_3d' }, true)}
                    className="flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                  >
                    <Video className="h-3.5 w-3.5" />
                    Replay Handoffs in 3D Office
                  </button>
                )}

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void runControl('simulate_failure', { action: 'simulate_failure' })}
                  className="flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 whitespace-nowrap"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Simulate Step Failure
                </button>
              </div>
            </div>

            {/* Execution Plan DAG Stages */}
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Execution Plan & Stage Reassignment
                </h3>
                <span className="font-mono text-xs tabular-nums text-slate-400">
                  {selectedTask.progress}% complete
                </span>
              </div>

              {!selectedTask.plan ? (
                <p className="mt-2 text-xs text-slate-400">
                  No execution plan generated yet for this task.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {selectedTask.plan.steps.map((step, index) => (
                    <div
                      key={step.id}
                      className="rounded-lg border border-white/10 bg-[#131822] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs tabular-nums text-slate-500">
                            0{index + 1}.
                          </span>
                          <span className="text-sm font-medium text-slate-100">{step.title}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <label className="sr-only" htmlFor={`reassign-${step.id}`}>
                            Reassign agent for {step.title}
                          </label>
                          <select
                            id={`reassign-${step.id}`}
                            value={step.agentId}
                            onChange={(e) =>
                              void runControl('reassign', {
                                action: 'reassign',
                                stepId: step.id,
                                agentId: e.target.value,
                              })
                            }
                            className="rounded border border-white/10 bg-[#0d1118] px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                          >
                            {agents
                              .filter((a) => a.enabled)
                              .map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name} ({a.shortTitle})
                                </option>
                              ))}
                          </select>
                          <span
                            className={`font-mono text-xs uppercase ${
                              step.status === 'completed'
                                ? 'text-emerald-400'
                                : step.status === 'failed'
                                  ? 'text-rose-400'
                                  : step.status === 'running'
                                    ? 'text-sky-400'
                                    : 'text-slate-400'
                            }`}
                          >
                            {step.status}
                          </span>
                        </div>
                      </div>

                      <p className="mt-2 text-xs text-slate-400">{step.objective}</p>
                      {step.dependsOn.length > 0 && (
                        <p className="mt-1 font-mono text-[11px] text-slate-500">
                          Depends on: {step.dependsOn.join(', ')}
                        </p>
                      )}
                      {step.summary && (
                        <p className="mt-2 border-t border-white/5 pt-2 text-xs text-slate-200">
                          {step.summary}
                        </p>
                      )}
                      {step.error && (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                          <span>{step.error}</span>
                          <button
                            type="button"
                            onClick={() =>
                              void runControl('retry-step', { action: 'retry', stepId: step.id })
                            }
                            className="shrink-0 font-semibold text-emerald-300 hover:underline"
                          >
                            Retry step
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Final Completion Report */}
            {selectedTask.finalReport && (
              <div className="rounded-lg border border-emerald-500/25 bg-[#121c1d] p-5">
                <h3 className="font-display text-sm font-semibold text-emerald-300">
                  Final Completion Report
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-200">
                  {selectedTask.finalReport}
                </p>
              </div>
            )}

            {/* Agent Timeline Messages + Provider Feedback */}
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Agent Messages & Feedback ({taskMessages.length})
              </h3>
              <div className="mt-3 space-y-2">
                {taskMessages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-white/10 bg-[#131822] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 text-slate-400">
                      <span className="font-medium text-slate-200">
                        {getAgentName(m.agentId)}
                        {m.toAgentId ? ` -> ${getAgentName(m.toAgentId)}` : ''}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {new Date(m.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-slate-300">
                      {m.content}
                    </p>
                    <div className="mt-2 flex items-center justify-between border-t border-white/5 pt-2">
                      <span className="font-mono text-[10px] text-slate-500">
                        {m.providerRequestId
                          ? `Request ID: ${m.providerRequestId}`
                          : 'Local orchestration record'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Thumbs up for message ${m.id}`}
                          onClick={() =>
                            void sendFeedback({
                              requestId: m.providerRequestId || `local-${m.id}`,
                              rating: 'up',
                              taskId: selectedTask.id,
                              agentId: m.agentId,
                              messageId: m.id,
                            })
                          }
                          className={`rounded p-1 ${
                            m.rating === 'up'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                          }`}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Thumbs down for message ${m.id}`}
                          onClick={() =>
                            void sendFeedback({
                              requestId: m.providerRequestId || `local-${m.id}`,
                              rating: 'down',
                              taskId: selectedTask.id,
                              agentId: m.agentId,
                              messageId: m.id,
                            })
                          }
                          className={`rounded p-1 ${
                            m.rating === 'down'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                          }`}
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Produced Artifacts */}
            {taskArtifacts.length > 0 && (
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Artifacts ({taskArtifacts.length})
                </h3>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {taskArtifacts.map((art) => (
                    <div
                      key={art.id}
                      className="rounded-lg border border-white/10 bg-[#131822] p-4"
                    >
                      <div className="text-xs font-semibold text-slate-100">{art.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {getAgentName(art.agentId)} · {art.type}
                      </div>
                      <pre className="mt-2.5 max-h-40 overflow-auto rounded bg-[#0b0e14] p-2.5 font-mono text-[11px] text-slate-300">
                        {art.content}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
