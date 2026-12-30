'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  FileText,
  Play,
  Plus,
  RefreshCw,
  Video,
} from 'lucide-react';
import { useWorkforceStore } from '@/lib/client/store';

export function OverviewView() {
  const agents = useWorkforceStore((s) => s.agents);
  const tasks = useWorkforceStore((s) => s.tasks);
  const artifacts = useWorkforceStore((s) => s.artifacts);
  const approvals = useWorkforceStore((s) => s.approvals);
  const providerStatus = useWorkforceStore((s) => s.providerStatus);
  const setActiveNav = useWorkforceStore((s) => s.setActiveNav);
  const setComposerOpen = useWorkforceStore((s) => s.setComposerOpen);
  const selectAgent = useWorkforceStore((s) => s.selectAgent);
  const selectTask = useWorkforceStore((s) => s.selectTask);

  const activeTasks = tasks.filter(
    (t) => t.status === 'in_progress' || t.status === 'planning' || t.status === 'queued',
  );
  const pendingApprovals = approvals.filter((a) => a.status === 'pending');

  return (
    <div className="h-full overflow-y-auto bg-[#0e1219] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
              Operations Overview
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Real-time multi-agent orchestration status, pending human approvals, and Coarena
              provider telemetry.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveNav('office')}
              className="rounded-lg border border-white/15 bg-[#151b26] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
            >
              Open 3D Office
            </button>
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              New Task
            </button>
          </div>
        </div>

        {/* 4-column clean KPI strip */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#131822] p-4">
            <div className="text-xs text-slate-400">Active Workforce</div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-100">
              {agents.filter((a) => a.enabled).length} / {agents.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">Specialized 3D employees</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#131822] p-4">
            <div className="text-xs text-slate-400">Active Tasks</div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
              {activeTasks.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">{tasks.length} persisted total</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#131822] p-4">
            <div className="text-xs text-slate-400">Pending Approvals</div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-400">
              {pendingApprovals.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">Workspace diff checkpoints</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#131822] p-4">
            <div className="text-xs text-slate-400">Artifacts Produced</div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-100">
              {artifacts.length}
            </div>
            <div className="mt-1 truncate text-xs text-slate-500">
              Coarena: {providerStatus.connected ? 'Connected' : 'Key Required'}
            </div>
          </div>
        </div>

        {/* Workforce Roster Summary */}
        <div className="rounded-xl border border-white/10 bg-[#131822]">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Live Agent Status Matrix
            </h2>
            <button
              type="button"
              onClick={() => setActiveNav('agents')}
              className="text-xs text-emerald-400 hover:underline"
            >
              Manage workforce
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Employee</th>
                  <th className="px-5 py-2.5 font-medium">Role</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium">Current Activity</th>
                  <th className="px-5 py-2.5 text-right font-medium">Artifacts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {agents.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => {
                      selectAgent(a.id);
                      setActiveNav('office');
                    }}
                    className="cursor-pointer hover:bg-white/[0.03]"
                  >
                    <td className="px-5 py-2.5 font-medium text-slate-100">{a.name}</td>
                    <td className="px-5 py-2.5 text-slate-400">{a.role}</td>
                    <td className="px-5 py-2.5 font-mono text-emerald-400">{a.status}</td>
                    <td className="max-w-xs truncate px-5 py-2.5 text-slate-300">
                      {a.currentActivity || 'Standing by'}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {a.stats.artifactsProduced}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Tasks */}
        <div className="rounded-xl border border-white/10 bg-[#131822]">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-slate-100">Recent Tasks</h2>
            <button
              type="button"
              onClick={() => setActiveNav('tasks')}
              className="text-xs text-emerald-400 hover:underline"
            >
              View all tasks
            </button>
          </div>
          <div className="divide-y divide-white/5">
            {tasks.slice(0, 5).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  selectTask(t.id);
                  setActiveNav('tasks');
                }}
                className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left hover:bg-white/[0.03]"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-slate-100">{t.title}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{t.currentStage}</div>
                </div>
                <div className="shrink-0 text-right font-mono text-xs tabular-nums text-slate-300">
                  {t.status} · {t.progress}%
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ArtifactsView() {
  const artifacts = useWorkforceStore((s) => s.artifacts);
  const agents = useWorkforceStore((s) => s.agents);
  const [selectedId, setSelectedId] = useState<string | null>(artifacts[0]?.id ?? null);

  const selected = artifacts.find((a) => a.id === selectedId) || artifacts[0] || null;
  const agentName = (id: string) => agents.find((a) => a.id === id)?.name || id;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#0e1219] lg:flex-row">
      <div className="w-full shrink-0 overflow-y-auto border-b border-white/10 lg:w-80 lg:border-b-0 lg:border-r">
        <div className="border-b border-white/10 px-4 py-3.5">
          <h1 className="font-display text-sm font-semibold text-slate-100">
            Produced Artifacts ({artifacts.length})
          </h1>
        </div>
        <div className="divide-y divide-white/5">
          {artifacts.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => setSelectedId(art.id)}
              className={`block w-full px-4 py-3 text-left ${
                selected?.id === art.id ? 'bg-[#17212c]' : 'hover:bg-white/[0.03]'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-medium text-slate-100">
                <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">{art.title}</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {agentName(art.agentId)} · {art.type}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {!selected ? (
          <p className="text-sm text-slate-400">No artifacts recorded yet.</p>
        ) : (
          <div className="mx-auto max-w-4xl space-y-4">
            <div className="border-b border-white/10 pb-4">
              <div className="font-mono text-xs uppercase text-emerald-400">{selected.type}</div>
              <h2 className="mt-1 font-display text-lg font-semibold text-slate-100">
                {selected.title}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Author: {agentName(selected.agentId)} ·{' '}
                {new Date(selected.createdAt).toLocaleString()}
                {selected.filePath ? ` · File: ${selected.filePath}` : ''}
              </p>
            </div>
            <p className="text-sm text-slate-300">{selected.summary}</p>
            <pre className="overflow-auto rounded-lg border border-white/10 bg-[#0a0d12] p-4 font-mono text-xs leading-relaxed text-slate-200">
              {selected.content}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

export function HistoryView() {
  const tasks = useWorkforceStore((s) => s.tasks);
  const events = useWorkforceStore((s) => s.events);
  const controlTask = useWorkforceStore((s) => s.controlTask);
  const selectTask = useWorkforceStore((s) => s.selectTask);
  const setActiveNav = useWorkforceStore((s) => s.setActiveNav);
  const setCameraMode = useWorkforceStore((s) => s.setCameraMode);

  return (
    <div className="h-full overflow-y-auto bg-[#0e1219] p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="border-b border-white/10 pb-4">
          <h1 className="font-display text-lg font-semibold text-slate-100">
            Persisted Execution History
          </h1>
          <p className="text-xs text-slate-400">
            Stored server-side on disk so tasks, plans, artifacts, approvals, and events survive
            reloads and server restarts.
          </p>
        </div>

        <div className="space-y-3">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#131822] p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="font-mono uppercase text-emerald-400">{task.status}</span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    {new Date(task.createdAt).toLocaleString()}
                  </span>
                </div>
                <div className="mt-1 font-display text-sm font-semibold text-slate-100">
                  {task.title}
                </div>
                <div className="mt-0.5 text-xs text-slate-400">{task.currentStage}</div>
              </div>

              <div className="flex items-center gap-2">
                {task.plan && task.plan.steps.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await controlTask(task.id, { action: 'replay_3d' });
                      setActiveNav('office');
                      setCameraMode('followTask');
                    }}
                    className="flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                  >
                    <Video className="h-3.5 w-3.5" />
                    Replay in 3D
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    selectTask(task.id);
                    setActiveNav('tasks');
                  }}
                  className="rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10 whitespace-nowrap"
                >
                  Inspect Timeline
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-white/10 bg-[#131822] p-4">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Recent Persisted Events ({events.length})
          </h2>
          <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto font-mono text-[11px]">
            {[...events].reverse().slice(0, 40).map((ev) => (
              <div key={ev.id} className="flex gap-3 text-slate-400">
                <span className="shrink-0 tabular-nums text-slate-500">
                  {new Date(ev.timestamp).toLocaleTimeString()}
                </span>
                <span className="text-emerald-400">{ev.type}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ModelsView() {
  const models = useWorkforceStore((s) => s.models);
  const providerStatus = useWorkforceStore((s) => s.providerStatus);
  const settings = useWorkforceStore((s) => s.settings);
  const refreshModels = useWorkforceStore((s) => s.refreshModels);
  const selectGlobalModel = useWorkforceStore((s) => s.selectGlobalModel);

  const [refreshing, setRefreshing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [manualModel, setManualModel] = useState(settings.globalModel);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshModels();
    setRefreshing(false);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await fetch('/api/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'test', modelId: settings.globalModel }),
    });
    const data = await res.json();
    setTesting(false);
    if (res.ok && data.ok) {
      setTestResult(
        `Connected (${data.model}, ${data.latencyMs}ms, Request ID: ${data.requestId || 'n/a'}): ${data.reply}`,
      );
    } else {
      setTestResult(`Connection check failed: ${data.error || 'Unknown error'}`);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#0e1219] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 className="font-display text-lg font-semibold text-slate-100">
              Coarena AI Models & Connectivity
            </h1>
            <p className="text-xs text-slate-400">
              Endpoint: {providerStatus.baseUrl} · Preferred free model:{' '}
              {providerStatus.preferredModel}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="flex items-center gap-1.5 rounded-md border border-white/15 bg-[#151b26] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh /models
            </button>
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className="flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              {testing ? 'Testing...' : 'Test Live Completion'}
            </button>
          </div>
        </div>

        {/* Status Card */}
        <div className="rounded-xl border border-white/10 bg-[#131822] p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <div className="text-xs text-slate-400">Server API Key</div>
              <div
                className={`mt-1 font-mono text-sm font-semibold ${
                  providerStatus.configured ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {providerStatus.configured ? 'Configured (Server-Only)' : 'Not Configured'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Global Active Model</div>
              <div className="mt-1 truncate font-mono text-sm font-semibold text-slate-100">
                {settings.globalModel}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Discovered Free Models</div>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-100">
                {providerStatus.freeModelsCount} / {providerStatus.availableModelsCount}
              </div>
            </div>
          </div>

          {providerStatus.error && (
            <p className="mt-3 border-t border-white/10 pt-3 text-xs text-amber-300">
              {providerStatus.error}
            </p>
          )}
          {testResult && (
            <p className="mt-3 border-t border-white/10 pt-3 font-mono text-xs text-emerald-300">
              {testResult}
            </p>
          )}

          {/* Manual model override input */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
            <label htmlFor="manual-model-id" className="text-xs text-slate-400">
              Manual Model ID:
            </label>
            <input
              id="manual-model-id"
              type="text"
              value={manualModel}
              onChange={(e) => setManualModel(e.target.value)}
              className="min-w-[240px] flex-1 rounded-md border border-white/10 bg-[#0b0e14] px-3 py-1.5 font-mono text-xs text-slate-100"
            />
            <button
              type="button"
              onClick={() => void selectGlobalModel(manualModel.trim())}
              className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
            >
              Set Global Model
            </button>
          </div>
        </div>

        {/* Dynamic /models Table */}
        <div className="rounded-xl border border-white/10 bg-[#131822]">
          <div className="border-b border-white/10 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Available Coarena Models ({models.length})
            </h2>
          </div>

          {models.length === 0 ? (
            <div className="p-6 text-xs text-slate-400">
              No models returned from Coarena yet. Set COARENA_API_KEY in server environment secrets
              and click &ldquo;Refresh /models&rdquo; to inspect live pricing and capabilities.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-slate-400">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Model ID</th>
                    <th className="px-5 py-2.5 font-medium">Tier</th>
                    <th className="px-5 py-2.5 font-medium">Capabilities</th>
                    <th className="px-5 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {models.map((m) => {
                    const isSelected = settings.globalModel === m.id;
                    return (
                      <tr key={m.id} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-2.5 font-mono text-slate-100">
                          <div className="flex items-center gap-2">
                            <Cpu className="h-3.5 w-3.5 text-slate-500" />
                            <span>{m.id}</span>
                          </div>
                        </td>
                        <td className="px-5 py-2.5">
                          <span className={m.isFree ? 'font-mono text-emerald-400' : 'text-slate-400'}>
                            {m.isFree ? 'Free ($0)' : 'Standard'}
                          </span>
                        </td>
                        <td className="px-5 py-2.5 text-slate-400">
                          {[
                            m.capabilities.chat && 'Chat',
                            m.capabilities.jsonMode && 'JSON',
                            m.capabilities.tools && 'Tools',
                            m.capabilities.vision && 'Vision',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          {isSelected ? (
                            <span className="inline-flex items-center gap-1 font-mono text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Active
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void selectGlobalModel(m.id)}
                              className="rounded border border-white/15 px-2.5 py-1 text-xs text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300"
                            >
                              Select
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SettingsView() {
  const settings = useWorkforceStore((s) => s.settings);
  const updateSettings = useWorkforceStore((s) => s.updateSettings);

  const toggleCheck = (chk: 'lint' | 'test' | 'build') => {
    const exists = settings.allowedChecks.includes(chk);
    const next = exists
      ? settings.allowedChecks.filter((c) => c !== chk)
      : [...settings.allowedChecks, chk];
    void updateSettings({ allowedChecks: next });
  };

  return (
    <div className="h-full overflow-y-auto bg-[#0e1219] p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="border-b border-white/10 pb-4">
          <h1 className="font-display text-lg font-semibold text-slate-100">
            Workforce & Rendering Settings
          </h1>
          <p className="text-xs text-slate-400">
            Configure concurrency guardrails, workspace permissions, and 3D performance options.
          </p>
        </div>

        {/* Orchestration & Tool Guardrails */}
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#131822] p-5">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Orchestration & Workspace Safety
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <label htmlFor="setting-concurrency" className="text-xs font-medium text-slate-200">
                Global Provider Concurrency Limit
              </label>
              <p className="text-[11px] text-slate-400">
                Maximum simultaneous Coarena API requests (default: 2).
              </p>
            </div>
            <select
              id="setting-concurrency"
              value={settings.maxConcurrency}
              onChange={(e) => void updateSettings({ maxConcurrency: Number(e.target.value) })}
              className="rounded-md border border-white/10 bg-[#0c1017] px-3 py-1.5 font-mono text-xs text-slate-100"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} concurrent
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-4">
            <div>
              <div className="text-xs font-medium text-slate-200">
                Require Human Approval for File Changes
              </div>
              <p className="text-[11px] text-slate-400">
                Agents propose diffs instead of mutating workspace files automatically.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Require human approval for file changes"
              checked={settings.requireApprovalForWrites}
              onChange={(e) => void updateSettings({ requireApprovalForWrites: e.target.checked })}
              className="h-4 w-4 accent-emerald-500"
            />
          </div>

          <div className="border-t border-white/10 pt-4">
            <div className="text-xs font-medium text-slate-200">Permitted Workspace Checks</div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Only enabled scripts below may be executed via the controlled tool registry.
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              {(['lint', 'test', 'build'] as const).map((chk) => (
                <label
                  key={chk}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-white/10 bg-[#0c1017] px-3 py-2 text-xs text-slate-200"
                >
                  <input
                    type="checkbox"
                    checked={settings.allowedChecks.includes(chk)}
                    onChange={() => toggleCheck(chk)}
                    className="h-3.5 w-3.5 accent-emerald-500"
                  />
                  <span className="font-mono">npm run {chk}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* 3D Rendering & Accessibility */}
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#131822] p-5">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            3D Office Performance & Accessibility
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <label htmlFor="setting-quality" className="text-xs font-medium text-slate-200">
                3D Rendering Quality
              </label>
              <p className="text-[11px] text-slate-400">
                Lower pixel density for integrated GPUs or battery savings.
              </p>
            </div>
            <select
              id="setting-quality"
              value={settings.renderQuality}
              onChange={(e) =>
                void updateSettings({
                  renderQuality: e.target.value as 'high' | 'balanced' | 'low',
                })
              }
              className="rounded-md border border-white/10 bg-[#0c1017] px-3 py-1.5 text-xs text-slate-100"
            >
              <option value="high">High</option>
              <option value="balanced">Balanced</option>
              <option value="low">Low (Performance)</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-4">
            <div>
              <div className="text-xs font-medium text-slate-200">Reduced Motion</div>
              <p className="text-[11px] text-slate-400">
                Minimize idle breathing, stride sway, and camera sweeps.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Reduced motion"
              checked={settings.reducedMotion}
              onChange={(e) => void updateSettings({ reducedMotion: e.target.checked })}
              className="h-4 w-4 accent-emerald-500"
            />
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-4">
            <div>
              <div className="text-xs font-medium text-slate-200">Prefer 2D Floorplan Mode</div>
              <p className="text-[11px] text-slate-400">
                Use lightweight 2D studio dashboard instead of WebGL 3D rendering.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Prefer 2D floorplan mode"
              checked={settings.prefer2DFallback}
              onChange={(e) => void updateSettings({ prefer2DFallback: e.target.checked })}
              className="h-4 w-4 accent-emerald-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
