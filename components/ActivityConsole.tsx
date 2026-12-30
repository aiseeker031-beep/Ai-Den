'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Terminal } from 'lucide-react';
import { useWorkforceStore } from '@/lib/client/store';

type ConsoleTab = 'all' | 'handoffs' | 'tools' | 'errors';

export default function ActivityConsole() {
  const events = useWorkforceStore((s) => s.events);
  const toolCalls = useWorkforceStore((s) => s.toolCalls);
  const agents = useWorkforceStore((s) => s.agents);
  const consoleCollapsed = useWorkforceStore((s) => s.consoleCollapsed);
  const toggleConsole = useWorkforceStore((s) => s.toggleConsole);
  const [tab, setTab] = useState<ConsoleTab>('all');

  const agentName = (id?: string) => {
    if (!id) return '';
    return agents.find((a) => a.id === id)?.name || id;
  };

  const rows = [
    ...events.map((ev) => {
      let summary = ev.type.replace(/_/g, ' ');
      let kind: ConsoleTab = 'all';
      if (ev.type === 'task_created') summary = `Task created: ${ev.title || ev.taskId}`;
      else if (ev.type === 'plan_created') summary = `Execution plan generated (${ev.stepCount || 0} stages)`;
      else if (ev.type === 'agent_assigned') summary = `${agentName(ev.agentId)} assigned: ${ev.objective || ''}`;
      else if (ev.type === 'agent_started') summary = `${agentName(ev.agentId)} started work`;
      else if (ev.type === 'agent_working') summary = `${agentName(ev.agentId)}: ${ev.activity}`;
      else if (ev.type === 'artifact_created') summary = `${agentName(ev.agentId)} produced artifact: ${ev.title || ev.artifactId}`;
      else if (ev.type === 'handoff_started') {
        kind = 'handoffs';
        summary = `Handoff started: ${agentName(ev.from)} -> ${agentName(ev.to)} (${ev.title || ev.artifactId})`;
      } else if (ev.type === 'handoff_completed') {
        kind = 'handoffs';
        summary = `Handoff received: ${agentName(ev.to)} acknowledged transfer from ${agentName(ev.from)}`;
      } else if (ev.type === 'approval_required') {
        kind = 'tools';
        summary = `Human approval required (${agentName(ev.agentId)}): ${ev.title || ev.approvalId}`;
      } else if (ev.type === 'approval_resolved') {
        kind = 'tools';
        summary = `Approval ${ev.approvalId} ${ev.status}`;
      } else if (ev.type === 'tool_executed') {
        kind = 'tools';
        summary = `Tool ${ev.tool} (${ev.status}): ${ev.summary || ''}`;
      } else if (ev.type === 'agent_completed') summary = `${agentName(ev.agentId)} completed stage`;
      else if (ev.type === 'agent_failed') {
        kind = 'errors';
        summary = `${agentName(ev.agentId)} failed: ${ev.error}`;
      } else if (ev.type === 'task_failed') {
        kind = 'errors';
        summary = `Task ${ev.taskId} failed: ${ev.error || 'Execution error'}`;
      } else if (ev.type === 'task_completed') summary = `Task ${ev.taskId} completed successfully`;

      return {
        id: ev.id,
        timestamp: ev.timestamp,
        tag: ev.type,
        kind,
        text: summary,
        isError: ev.type === 'agent_failed' || ev.type === 'task_failed',
      };
    }),
    ...toolCalls.slice(0, 30).map((tc) => ({
      id: tc.id,
      timestamp: tc.createdAt,
      tag: tc.tool,
      kind: tc.status === 'failed' ? ('errors' as const) : ('tools' as const),
      text: `${agentName(tc.agentId)} -> ${tc.tool} [${tc.status}] ${tc.error || tc.output || ''}`,
      isError: tc.status === 'failed',
    })),
  ]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .filter((row) => (tab === 'all' ? true : row.kind === tab))
    .slice(0, 60);

  return (
    <section
      aria-label="Live Activity Console"
      className="flex shrink-0 flex-col border-t border-white/10 bg-[#10141c]"
    >
      <div className="flex items-center justify-between gap-4 px-4 py-2">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={toggleConsole}
            className="flex items-center gap-2 text-xs font-semibold text-slate-200 hover:text-white whitespace-nowrap"
          >
            <Terminal className="h-3.5 w-3.5 text-emerald-400" />
            Activity Console
            {consoleCollapsed ? (
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            )}
          </button>

          {!consoleCollapsed && (
            <div className="flex items-center gap-1 rounded-md bg-white/5 p-0.5">
              {(['all', 'handoffs', 'tools', 'errors'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium capitalize transition-colors whitespace-nowrap ${
                    tab === t
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>

        <span className="font-mono text-[11px] tabular-nums text-slate-500">
          {rows.length} events
        </span>
      </div>

      {!consoleCollapsed && (
        <div className="h-36 overflow-y-auto border-t border-white/5 px-4 py-2 font-mono text-[11px]">
          {rows.length === 0 ? (
            <p className="py-4 text-slate-500">No execution events matching this filter.</p>
          ) : (
            <div className="space-y-1">
              {rows.map((row) => (
                <div
                  key={row.id}
                  className="flex items-baseline gap-3 py-0.5 text-slate-300"
                >
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {new Date(row.timestamp).toLocaleTimeString()}
                  </span>
                  <span
                    className={`w-32 shrink-0 truncate ${
                      row.isError
                        ? 'text-rose-400'
                        : row.kind === 'handoffs'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                    }`}
                  >
                    {row.tag}
                  </span>
                  <span className={`min-w-0 flex-1 truncate ${row.isError ? 'text-rose-300' : ''}`}>
                    {row.text}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
