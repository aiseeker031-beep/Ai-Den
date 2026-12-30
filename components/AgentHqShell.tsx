'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { motion } from 'motion/react';
import {
  Box,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cpu,
  FileText,
  FolderGit2,
  History,
  LayoutDashboard,
  ListTodo,
  Menu,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useWorkforceStore, type CameraMode, type NavSection } from '@/lib/client/store';
import type { WorkforceEvent } from '@/lib/types';
import ActivityConsole from './ActivityConsole';
import AgentInspectorPanel from './AgentInspectorPanel';
import OfficeFloorplan2D from './OfficeFloorplan2D';
import TaskComposerModal from './TaskComposerModal';
import AgentsView from './views/AgentsView';
import {
  ArtifactsView,
  HistoryView,
  ModelsView,
  OverviewView,
  SettingsView,
} from './views/ModelsSettingsViews';
import TasksView from './views/TasksView';
import WorkspaceView from './views/WorkspaceView';

const OfficeScene3D = dynamic(() => import('./office3d/OfficeScene3D'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#0d1015] text-xs text-slate-400">
      Initializing 3D AI Operations Center...
    </div>
  ),
});

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'office', label: '3D Office', icon: Box },
  { id: 'tasks', label: 'Tasks', icon: ListTodo },
  { id: 'agents', label: 'Agents', icon: Users },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'artifacts', label: 'Artifacts', icon: FileText },
  { id: 'history', label: 'Execution History', icon: History },
  { id: 'models', label: 'AI Models', icon: Cpu },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const CAMERA_BUTTONS: Array<{ id: CameraMode; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'topDown', label: 'Top-Down' },
  { id: 'followAgent', label: 'Follow Agent' },
  { id: 'followTask', label: 'Follow Task' },
  { id: 'cinematic', label: 'Cinematic' },
];

export default function AgentHqShell() {
  const hydrate = useWorkforceStore((s) => s.hydrate);
  const applyLiveEvent = useWorkforceStore((s) => s.applyLiveEvent);
  const setSseConnected = useWorkforceStore((s) => s.setSseConnected);

  const activeNav = useWorkforceStore((s) => s.activeNav);
  const setActiveNav = useWorkforceStore((s) => s.setActiveNav);
  const viewMode = useWorkforceStore((s) => s.viewMode);
  const setViewMode = useWorkforceStore((s) => s.setViewMode);
  const cameraMode = useWorkforceStore((s) => s.cameraMode);
  const setCameraMode = useWorkforceStore((s) => s.setCameraMode);
  const resetCamera = useWorkforceStore((s) => s.resetCamera);
  const playbackPaused = useWorkforceStore((s) => s.playbackPaused);
  const togglePlaybackPaused = useWorkforceStore((s) => s.togglePlaybackPaused);
  const sidebarCollapsed = useWorkforceStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useWorkforceStore((s) => s.toggleSidebar);
  const inspectorCollapsed = useWorkforceStore((s) => s.inspectorCollapsed);
  const toggleInspector = useWorkforceStore((s) => s.toggleInspector);
  const setComposerOpen = useWorkforceStore((s) => s.setComposerOpen);
  const controlTask = useWorkforceStore((s) => s.controlTask);

  const agents = useWorkforceStore((s) => s.agents);
  const initialized = useWorkforceStore((s) => s.initialized);
  const activeHandoffs = useWorkforceStore((s) => s.activeHandoffs);
  const tasks = useWorkforceStore((s) => s.tasks);
  const projects = useWorkforceStore((s) => s.projects);
  const approvals = useWorkforceStore((s) => s.approvals);
  const settings = useWorkforceStore((s) => s.settings);
  const models = useWorkforceStore((s) => s.models);
  const providerStatus = useWorkforceStore((s) => s.providerStatus);
  const selectGlobalModel = useWorkforceStore((s) => s.selectGlobalModel);
  const selectAgent = useWorkforceStore((s) => s.selectAgent);
  const selectedAgentId = useWorkforceStore((s) => s.selectedAgentId);
  const consoleCollapsed = useWorkforceStore((s) => s.consoleCollapsed);
  const toggleConsole = useWorkforceStore((s) => s.toggleConsole);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  // Hydrate initial persisted state + connect real-time SSE stream
  useEffect(() => {
    void hydrate();

    const es = new EventSource('/api/events');
    es.onopen = () => setSseConnected(true);
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as WorkforceEvent;
        if (parsed && parsed.type) {
          applyLiveEvent(parsed);
        }
      } catch {
        // Ignore malformed comment frames
      }
    };
    es.onerror = () => setSseConnected(false);

    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [hydrate, applyLiveEvent, setSseConnected]);

  // On narrow mobile viewports, default to usable 2D floorplan & collapsed console
  useEffect(() => {
    const checkViewport = () => {
      const mobile = window.innerWidth < 768;
      setIsMobileViewport(mobile);
      if (mobile && !useWorkforceStore.getState().consoleCollapsed) {
        useWorkforceStore.getState().toggleConsole();
      }
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  void consoleCollapsed;
  void toggleConsole;

  const activeTaskCount = tasks.filter(
    (t) => t.status === 'in_progress' || t.status === 'planning' || t.status === 'queued',
  ).length;
  const workingAgentCount = agents.filter(
    (a) => a.status === 'Working' || a.status === 'Planning' || a.status === 'Handover',
  ).length;
  const pendingApprovalCount = approvals.filter((a) => a.status === 'pending').length;
  const activeProject =
    projects.find((p) => p.id === settings.activeProjectId) || projects[0];
  const replayableTask = tasks.find((t) => t.plan && t.plan.steps.length > 0);

  const effectiveViewMode = isMobileViewport && viewMode === '3d' ? '2d' : viewMode;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0d1015] text-[#f1f5f9]">
      {/* Top Navigation Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#10141c] px-4">
        <div className="flex min-w-0 items-center gap-4">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/5 hover:text-white md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('office')}
            className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            AGENT HQ
          </button>

          <div className="hidden items-center gap-2 text-xs text-slate-400 lg:flex">
            <span>/</span>
            <span className="truncate font-medium text-slate-200">
              {activeProject?.name || 'Auth Starter Workspace'}
            </span>
            <span>·</span>
            <span className="font-mono tabular-nums text-slate-300">
              {workingAgentCount > 0 ? `${workingAgentCount} active` : 'Workforce standby'}
            </span>
            <span>·</span>
            <span className="font-mono tabular-nums text-slate-300">
              {activeTaskCount} active tasks
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {/* API connection text status (no pulsing dots) */}
          <button
            type="button"
            onClick={() => setActiveNav('models')}
            className="hidden items-center gap-2 text-xs text-slate-300 hover:text-white xl:flex whitespace-nowrap shrink-0"
          >
            <span
              className={`font-mono ${
                providerStatus.connected
                  ? 'text-emerald-400'
                  : providerStatus.configured
                    ? 'text-amber-400'
                    : 'text-slate-400'
              }`}
            >
              Coarena: {providerStatus.connected ? 'Connected' : providerStatus.configured ? 'Checking' : 'Key Required'}
            </span>
          </button>

          {/* Compact global model selector */}
          <div className="hidden sm:block">
            <label htmlFor="top-model-select" className="sr-only">
              Global Coarena Model
            </label>
            <select
              id="top-model-select"
              value={settings.globalModel}
              onChange={(e) => void selectGlobalModel(e.target.value)}
              className="max-w-[190px] truncate rounded-md border border-white/10 bg-[#151b26] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              {!models.some((m) => m.id === settings.globalModel) && (
                <option value={settings.globalModel}>{settings.globalModel}</option>
              )}
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} {m.isFree ? '(Free)' : ''}
                </option>
              ))}
            </select>
          </div>

          {pendingApprovalCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveNav('projects')}
              className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 font-mono text-xs font-medium text-amber-300 hover:bg-amber-500/25 whitespace-nowrap shrink-0"
            >
              {pendingApprovalCount} Approval{pendingApprovalCount > 1 ? 's' : ''}
            </button>
          )}

          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Task
          </button>
        </div>
      </header>

      {/* Main Body: Left Sidebar + Center Workspace + Right Inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 flex md:hidden">
            <div className="flex w-64 flex-col border-r border-white/10 bg-[#10141c] p-3">
              <div className="mb-3 flex items-center justify-between px-2">
                <span className="font-display text-sm font-bold text-slate-100">Navigation</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1 text-slate-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveNav(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-xs font-medium ${
                        active
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              aria-label="Dismiss navigation drawer"
              className="flex-1 bg-black/60"
              onClick={() => setMobileMenuOpen(false)}
            />
          </div>
        )}

        {/* Desktop Left Sidebar */}
        <aside
          aria-label="Primary Sidebar"
          className={`hidden shrink-0 flex-col border-r border-white/10 bg-[#10141c] transition-all md:flex ${
            sidebarCollapsed ? 'w-14' : 'w-56'
          }`}
        >
          <nav className="flex-1 space-y-1 overflow-y-auto p-2.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => setActiveNav(item.id)}
                  className={`flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}

            {/* Quick Agent Selector List in Sidebar */}
            {!sidebarCollapsed && agents.length > 0 && (
              <div className="mt-5 border-t border-white/10 pt-4">
                <div className="px-2 text-[11px] font-medium text-slate-500">
                  Team Roster ({agents.length})
                </div>
                <div className="mt-2 space-y-0.5">
                  {agents.map((ag) => (
                    <button
                      key={ag.id}
                      type="button"
                      onClick={() => {
                        selectAgent(ag.id);
                        if (activeNav === 'office') {
                          setCameraMode('focusOffice', ag.id);
                        }
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-[11px] transition-colors ${
                        selectedAgentId === ag.id
                          ? 'bg-white/10 text-slate-100'
                          : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-xs"
                          style={{ backgroundColor: ag.accentColor }}
                        />
                        <span className="truncate">{ag.shortTitle}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-500">
                        {ag.status}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </nav>

          <div className="border-t border-white/10 p-2">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex w-full items-center justify-center rounded-md py-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          </div>
        </aside>

        {/* Center Main Workspace + Bottom Console */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <main className="relative min-h-0 flex-1 overflow-hidden">
            {activeNav === 'office' && (
              <div className="relative h-full w-full">
                {effectiveViewMode === '3d' ? (
                  initialized && agents.length > 0 ? (
                    <OfficeScene3D />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#0d1015] text-xs text-slate-400">
                      Loading 3D AI Operations Center...
                    </div>
                  )
                ) : (
                  <OfficeFloorplan2D />
                )}

                {/* Active Handoff Live Callout (top-center, only when a transfer is in progress) */}
                {effectiveViewMode === '3d' &&
                  activeHandoffs.some((h) => !h.completed) && (
                    <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-3">
                      {activeHandoffs
                        .filter((h) => !h.completed)
                        .slice(-1)
                        .map((h) => {
                          const fromAg = agents.find((a) => a.id === h.fromAgentId);
                          const toAg = agents.find((a) => a.id === h.toAgentId);
                          return (
                            <div
                              key={h.id}
                              className="rounded-lg border border-emerald-500/40 bg-[#111720]/95 px-3.5 py-1.5 text-xs text-slate-200 shadow-lg"
                            >
                              <span className="font-mono text-emerald-400">HANDOFF</span>
                              <span className="mx-2 text-slate-500">·</span>
                              <span className="font-medium text-slate-100">
                                {fromAg?.name || h.fromAgentId} → {toAg?.name || h.toAgentId}
                              </span>
                              <span className="mx-2 text-slate-500">·</span>
                              <span className="text-slate-300">{h.title}</span>
                            </div>
                          );
                        })}
                    </div>
                  )}

                {/* Compact Re-open Inspector Button when collapsed */}
                {inspectorCollapsed && (
                  <button
                    type="button"
                    onClick={toggleInspector}
                    aria-label="Open agent inspector"
                    className="absolute right-3 top-3 z-20 rounded-md border border-white/15 bg-[#121721]/95 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/50"
                  >
                    Inspect Agent
                  </button>
                )}

                {/* Unified Single-Row Collapsible Bottom Scene Control Dock (3D mode only) */}
                {effectiveViewMode === '3d' && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center px-3">
                    <button
                      type="button"
                      onClick={() => setDockCollapsed((v) => !v)}
                      className="pointer-events-auto mb-1 flex items-center gap-1 rounded-t-md border border-b-0 border-white/15 bg-[#121721] px-2.5 py-0.5 text-[11px] text-slate-400 hover:text-slate-100"
                    >
                      {dockCollapsed ? (
                        <>
                          <ChevronUp className="h-3 w-3" /> Show Scene Controls
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3 w-3" /> Hide Controls
                        </>
                      )}
                    </button>

                    {!dockCollapsed && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16 }}
                        className="pointer-events-auto flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-xl border border-white/15 bg-[#121721]/95 px-2.5 py-1.5 shadow-2xl"
                      >
                        <span className="hidden items-center pr-1 text-slate-400 xl:flex">
                          <Camera className="h-3.5 w-3.5 text-emerald-400" />
                        </span>
                        {CAMERA_BUTTONS.map((btn) => (
                          <button
                            key={btn.id}
                            type="button"
                            onClick={() => setCameraMode(btn.id)}
                            className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                              cameraMode === btn.id
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            {btn.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={resetCamera}
                          aria-label="Reset camera"
                          className="flex items-center gap-1 rounded-md bg-white/5 px-2 py-1.5 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reset
                        </button>
                        <div className="mx-0.5 h-4 w-px shrink-0 bg-white/10" />
                        <button
                          type="button"
                          onClick={togglePlaybackPaused}
                          className="flex items-center gap-1 rounded-md bg-white/5 px-2 py-1.5 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
                        >
                          {playbackPaused ? (
                            <>
                              <Play className="h-3 w-3 text-emerald-400" /> Resume
                            </>
                          ) : (
                            <>
                              <Pause className="h-3 w-3" /> Pause
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('2d')}
                          className="rounded-md bg-white/5 px-2 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
                        >
                          2D View
                        </button>
                        {replayableTask && (
                          <button
                            type="button"
                            onClick={async () => {
                              await controlTask(replayableTask.id, { action: 'replay_3d' });
                              setCameraMode('followTask');
                            }}
                            className="flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap shrink-0"
                          >
                            <Video className="h-3 w-3" />
                            Replay
                          </button>
                        )}
                      </motion.div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeNav === 'overview' && <OverviewView />}
            {activeNav === 'tasks' && <TasksView />}
            {activeNav === 'agents' && <AgentsView />}
            {activeNav === 'projects' && <WorkspaceView />}
            {activeNav === 'artifacts' && <ArtifactsView />}
            {activeNav === 'history' && <HistoryView />}
            {activeNav === 'models' && <ModelsView />}
            {activeNav === 'settings' && <SettingsView />}
          </main>

          {/* Collapsible Bottom Activity Console */}
          <ActivityConsole />
        </div>

        {/* Collapsible Right Agent Inspector (desktop) */}
        <div className="hidden lg:flex">
          <AgentInspectorPanel />
        </div>
      </div>

      {/* Task Composer Modal */}
      <TaskComposerModal />
    </div>
  );
}
