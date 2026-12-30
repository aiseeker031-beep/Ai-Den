'use client';

import React from 'react';
import { useWorkforceStore } from '@/lib/client/store';

export default function OfficeFloorplan2D() {
  const agents = useWorkforceStore((s) => s.agents);
  const selectedAgentId = useWorkforceStore((s) => s.selectedAgentId);
  const selectAgent = useWorkforceStore((s) => s.selectAgent);
  const activeHandoffs = useWorkforceStore((s) => s.activeHandoffs);
  const tasks = useWorkforceStore((s) => s.tasks);

  const activeTask =
    tasks.find((t) => t.status === 'in_progress' || t.status === 'planning') || tasks[0];

  const northAgents = agents.filter((a) => a.office.deskPosition.z < 0);
  const southAgents = agents.filter((a) => a.office.deskPosition.z >= 0);

  const setViewMode = useWorkforceStore((s) => s.setViewMode);
  const controlTask = useWorkforceStore((s) => s.controlTask);
  const replayableTask = tasks.find((t) => t.plan && t.plan.steps.length > 0);

  return (
    <div
      className="flex h-full w-full flex-col justify-between overflow-auto bg-[#0f131b] p-4 pb-8 sm:p-6"
      data-testid="office-2d-floorplan"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              2D Operations Floorplan
            </h2>
            <p className="text-xs text-slate-400">
              Interactive studio map synced to live orchestration events
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeHandoffs.filter((h) => !h.completed).length > 0 && (
              <span className="font-mono text-xs text-emerald-400">
                In transit: {activeHandoffs.filter((h) => !h.completed).map((h) => h.title).join(', ')}
              </span>
            )}
            {replayableTask && (
              <button
                type="button"
                onClick={() => void controlTask(replayableTask.id, { action: 'replay_3d' })}
                className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap"
              >
                Replay Handoff
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
            >
              3D Office
            </button>
          </div>
        </div>

        {/* North Wing */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {northAgents.map((agent) => {
            const isSelected = agent.id === selectedAgentId;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => selectAgent(agent.id)}
                className={`flex flex-col items-start rounded-lg border p-3.5 text-left transition-colors ${
                  isSelected
                    ? 'border-emerald-500/70 bg-[#17222b]'
                    : 'border-white/10 bg-[#141923] hover:border-white/25'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: agent.accentColor }}
                  />
                  <span className="font-mono text-[11px] text-slate-400">{agent.status}</span>
                </div>
                <span className="mt-2 font-display text-sm font-semibold text-slate-100">
                  {agent.name}
                </span>
                <span className="text-xs text-slate-400">{agent.shortTitle}</span>
                <p className="mt-2 line-clamp-2 text-[11px] text-slate-300">
                  {agent.currentActivity || 'Standing by at workstation'}
                </p>
                {agent.progress > 0 && (
                  <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${agent.progress}%` }}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Central Boulevard & Task Board */}
        <div className="rounded-lg border border-emerald-500/25 bg-[#121922] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] text-emerald-400">CENTRAL TASK BOARD</span>
              <h3 className="mt-0.5 font-display text-sm font-semibold text-slate-100">
                {activeTask?.title || 'Ready for task assignment'}
              </h3>
              <p className="text-xs text-slate-400">
                {activeTask?.currentStage || 'Submit a task to initiate multi-agent orchestration'}
              </p>
            </div>
            <div className="text-right font-mono text-xs tabular-nums text-slate-300">
              <div>Status: {activeTask?.status || 'idle'}</div>
              <div>Progress: {activeTask?.progress ?? 0}%</div>
            </div>
          </div>
        </div>

        {/* South Wing */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {southAgents.map((agent) => {
            const isSelected = agent.id === selectedAgentId;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => selectAgent(agent.id)}
                className={`flex flex-col items-start rounded-lg border p-3.5 text-left transition-colors ${
                  isSelected
                    ? 'border-emerald-500/70 bg-[#17222b]'
                    : 'border-white/10 bg-[#141923] hover:border-white/25'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: agent.accentColor }}
                  />
                  <span className="font-mono text-[11px] text-slate-400">{agent.status}</span>
                </div>
                <span className="mt-2 font-display text-sm font-semibold text-slate-100">
                  {agent.name}
                </span>
                <span className="text-xs text-slate-400">{agent.shortTitle}</span>
                <p className="mt-2 line-clamp-2 text-[11px] text-slate-300">
                  {agent.currentActivity || 'Standing by at workstation'}
                </p>
                {agent.progress > 0 && (
                  <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${agent.progress}%` }}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
