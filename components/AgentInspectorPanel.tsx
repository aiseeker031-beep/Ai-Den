'use client';

import React, { useState } from 'react';
import {
  Camera,
  ChevronRight,
  Crosshair,
  FileText,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { useWorkforceStore } from '@/lib/client/store';

export default function AgentInspectorPanel() {
  const agents = useWorkforceStore((s) => s.agents);
  const selectedAgentId = useWorkforceStore((s) => s.selectedAgentId);
  const messages = useWorkforceStore((s) => s.messages);
  const artifacts = useWorkforceStore((s) => s.artifacts);
  const models = useWorkforceStore((s) => s.models);
  const settings = useWorkforceStore((s) => s.settings);
  const inspectorCollapsed = useWorkforceStore((s) => s.inspectorCollapsed);
  const toggleInspector = useWorkforceStore((s) => s.toggleInspector);
  const setCameraMode = useWorkforceStore((s) => s.setCameraMode);
  const setActiveNav = useWorkforceStore((s) => s.setActiveNav);
  const updateAgent = useWorkforceStore((s) => s.updateAgent);
  const sendFeedback = useWorkforceStore((s) => s.sendFeedback);

  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  if (inspectorCollapsed) return null;

  const agent = agents.find((a) => a.id === selectedAgentId) || agents[0];
  if (!agent) return null;

  const agentMessages = messages
    .filter((m) => m.agentId === agent.id || m.toAgentId === agent.id)
    .slice(-8)
    .reverse();

  const agentArtifacts = artifacts.filter((a) => a.agentId === agent.id).slice(0, 6);

  const handleFeedback = async (
    requestId: string,
    rating: 'up' | 'down',
    taskId?: string,
    messageId?: string,
  ) => {
    const res = await sendFeedback({
      requestId,
      rating,
      taskId,
      agentId: agent.id,
      messageId,
    });
    if (res.ok) {
      setFeedbackNotice(res.statusText || `Recorded ${rating} feedback`);
      setTimeout(() => setFeedbackNotice(null), 4000);
    }
  };

  return (
    <aside
      aria-label="Agent Inspector"
      className="flex h-full w-80 shrink-0 flex-col border-l border-white/10 bg-[#12161f]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: agent.accentColor }}
            />
            <h2 className="truncate font-display text-sm font-semibold text-slate-100">
              {agent.name}
            </h2>
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-400">
            {agent.role} · {agent.office.label}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleInspector}
          aria-label="Collapse agent inspector"
          className="rounded-md p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {/* Status & Camera Controls */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Status</span>
            <span
              className={`font-mono font-medium ${
                agent.status === 'Blocked'
                  ? 'text-rose-400'
                  : agent.status === 'Working' || agent.status === 'Planning'
                    ? 'text-emerald-400'
                    : agent.status === 'Handover'
                      ? 'text-amber-400'
                      : 'text-slate-200'
              }`}
            >
              {agent.status}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Progress</span>
              <span className="font-mono tabular-nums text-slate-300">{agent.progress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${agent.progress}%` }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#161c28] p-3">
            <div className="text-[11px] font-medium text-slate-400">Current Activity</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">
              {agent.currentActivity || 'Standing by at workstation'}
            </p>
            {agent.currentObjective && (
              <p className="mt-2 border-t border-white/10 pt-2 text-[11px] text-slate-400">
                Objective: {agent.currentObjective}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveNav('office');
                setCameraMode('focusOffice', agent.id);
              }}
              className="flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-[#171d29] px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-white whitespace-nowrap"
            >
              <Crosshair className="h-3.5 w-3.5" />
              Focus Office
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveNav('office');
                setCameraMode('followAgent', agent.id);
              }}
              className="flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-[#171d29] px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-white whitespace-nowrap"
            >
              <Camera className="h-3.5 w-3.5" />
              Follow Agent
            </button>
          </div>
        </div>

        {/* Per-Agent Model Override */}
        <div className="space-y-1.5 border-t border-white/10 pt-4">
          <label
            htmlFor="inspector-model-override"
            className="block text-xs font-medium text-slate-400"
          >
            Model Assignment
          </label>
          <select
            id="inspector-model-override"
            value={agent.modelOverride || ''}
            onChange={(e) =>
              void updateAgent(agent.id, { modelOverride: e.target.value || null })
            }
            className="w-full rounded-md border border-white/10 bg-[#161c28] px-2.5 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">Global ({settings.globalModel})</option>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} {m.isFree ? '(Free)' : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Performance Metrics */}
        <div className="border-t border-white/10 pt-4">
          <h3 className="text-xs font-semibold text-slate-300">Performance</h3>
          <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Tasks</span>
              <span className="font-mono tabular-nums text-slate-100">
                {agent.stats.tasksCompleted}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Artifacts</span>
              <span className="font-mono tabular-nums text-slate-100">
                {agent.stats.artifactsProduced}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Handoffs</span>
              <span className="font-mono tabular-nums text-slate-100">
                {agent.stats.handoffsSent}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Tokens</span>
              <span className="font-mono tabular-nums text-slate-100">
                {agent.stats.totalTokens.toLocaleString()}
              </span>
            </div>
          </div>
          {agent.stats.lastRequestId && (
            <p className="mt-2 truncate font-mono text-[11px] text-slate-500">
              Last Req ID: {agent.stats.lastRequestId}
            </p>
          )}
        </div>

        {/* Output Artifacts */}
        <div className="border-t border-white/10 pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-300">Output Artifacts</h3>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {agentArtifacts.length}
            </span>
          </div>
          {agentArtifacts.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No artifacts produced yet.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {agentArtifacts.map((art) => (
                <li
                  key={art.id}
                  className="rounded-md border border-white/10 bg-[#161c28] p-2.5"
                >
                  <div className="flex items-start gap-2">
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-slate-100">
                        {art.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {art.type} · {new Date(art.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Messages with Coarena Feedback */}
        <div className="border-t border-white/10 pt-4">
          <h3 className="text-xs font-semibold text-slate-300">Recent Messages</h3>
          {feedbackNotice && (
            <p className="mt-1.5 text-[11px] text-emerald-400">{feedbackNotice}</p>
          )}
          {agentMessages.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No recorded messages for this agent.</p>
          ) : (
            <ul className="mt-2 space-y-2.5">
              {agentMessages.map((msg) => (
                <li
                  key={msg.id}
                  className="rounded-md border border-white/10 bg-[#161c28] p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="capitalize">{msg.role}</span>
                    <span className="font-mono tabular-nums">
                      {new Date(msg.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-4 leading-relaxed text-slate-200">{msg.content}</p>
                  {msg.providerRequestId && (
                    <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5">
                      <span className="truncate font-mono text-[10px] text-slate-500">
                        {msg.providerRequestId.slice(0, 18)}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Rate response ${msg.id} thumbs up`}
                          onClick={() =>
                            void handleFeedback(
                              msg.providerRequestId!,
                              'up',
                              msg.taskId,
                              msg.id,
                            )
                          }
                          className={`rounded p-1 transition-colors ${
                            msg.rating === 'up'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                          }`}
                        >
                          <ThumbsUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Rate response ${msg.id} thumbs down`}
                          onClick={() =>
                            void handleFeedback(
                              msg.providerRequestId!,
                              'down',
                              msg.taskId,
                              msg.id,
                            )
                          }
                          className={`rounded p-1 transition-colors ${
                            msg.rating === 'down'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                          }`}
                        >
                          <ThumbsDown className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
