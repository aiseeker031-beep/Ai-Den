'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useWorkforceStore } from '@/lib/client/store';

export default function AgentsView() {
  const agents = useWorkforceStore((s) => s.agents);
  const models = useWorkforceStore((s) => s.models);
  const settings = useWorkforceStore((s) => s.settings);
  const updateAgent = useWorkforceStore((s) => s.updateAgent);
  const addAgent = useWorkforceStore((s) => s.addAgent);
  const removeAgent = useWorkforceStore((s) => s.removeAgent);
  const selectAgent = useWorkforceStore((s) => s.selectAgent);
  const setActiveNav = useWorkforceStore((s) => s.setActiveNav);
  const setCameraMode = useWorkforceStore((s) => s.setCameraMode);

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [shortTitle, setShortTitle] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [accentColor, setAccentColor] = useState('#10b981');
  const [formErr, setFormErr] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    if (name.trim().length < 2 || role.trim().length < 2 || systemPrompt.trim().length < 10) {
      setFormErr('Provide a name, role, and system prompt (at least 10 characters).');
      return;
    }
    const res = await addAgent({
      name: name.trim(),
      role: role.trim(),
      shortTitle: (shortTitle.trim() || role.trim().split(' ')[0]).slice(0, 20),
      department: 'Specialists',
      accentColor,
      systemPrompt: systemPrompt.trim(),
      skills: ['Specialized Analysis', 'Artifact Delivery'],
    });
    if (!res.ok) {
      setFormErr(res.error || 'Could not add agent');
      return;
    }
    setName('');
    setRole('');
    setShortTitle('');
    setSystemPrompt('');
    setShowAdd(false);
  };

  return (
    <div className="h-full overflow-y-auto bg-[#0e1219] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 className="font-display text-lg font-semibold text-slate-100">
              AI Workforce Roster
            </h1>
            <p className="text-xs text-slate-400">
              {agents.filter((a) => a.enabled).length} of {agents.length} specialized agents enabled
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Specialist Agent
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleCreate}
            className="space-y-4 rounded-xl border border-emerald-500/30 bg-[#131822] p-5"
          >
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Configure New AI Employee
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="new-agent-name" className="block text-xs text-slate-400">
                  Name
                </label>
                <input
                  id="new-agent-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Maya Lin"
                  className="mt-1 w-full rounded-md border border-white/10 bg-[#0c1017] px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="new-agent-role" className="block text-xs text-slate-400">
                  Role
                </label>
                <input
                  id="new-agent-role"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g. Data Engineer"
                  className="mt-1 w-full rounded-md border border-white/10 bg-[#0c1017] px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="new-agent-short" className="block text-xs text-slate-400">
                  Short Label & Accent
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="new-agent-short"
                    type="text"
                    value={shortTitle}
                    onChange={(e) => setShortTitle(e.target.value)}
                    placeholder="Data"
                    className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#0c1017] px-3 py-2 text-xs text-slate-100"
                  />
                  <input
                    type="color"
                    aria-label="Agent accent color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-white/10 bg-transparent"
                  />
                </div>
              </div>
            </div>
            <div>
              <label htmlFor="new-agent-prompt" className="block text-xs text-slate-400">
                System Instructions
              </label>
              <textarea
                id="new-agent-prompt"
                rows={3}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="Define domain expertise, deliverables, and review standards..."
                className="mt-1 w-full rounded-md border border-white/10 bg-[#0c1017] px-3 py-2 text-xs text-slate-100"
              />
            </div>
            {formErr && <p className="text-xs text-rose-400">{formErr}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950"
              >
                Create Agent
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {agents.map((agent) => (
            <div
              key={agent.id}
              className={`rounded-xl border p-5 transition-colors ${
                agent.enabled
                  ? 'border-white/10 bg-[#131822]'
                  : 'border-white/5 bg-[#10141c] opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: agent.accentColor }}
                    />
                    <h2 className="truncate font-display text-sm font-semibold text-slate-100">
                      {agent.name}
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {agent.role} · {agent.office.label}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void updateAgent(agent.id, { enabled: !agent.enabled })}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                      agent.enabled
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-white/10 text-slate-400'
                    }`}
                  >
                    {agent.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  {agent.id !== 'agent-manager' && (
                    <button
                      type="button"
                      aria-label={`Remove ${agent.name}`}
                      onClick={() => void removeAgent(agent.id)}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-300">
                {agent.systemPrompt}
              </p>

              <div className="mt-3 text-[11px] text-slate-400">
                Skills: {agent.skills.join(' · ')}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                <select
                  aria-label={`Model override for ${agent.name}`}
                  value={agent.modelOverride || ''}
                  onChange={(e) =>
                    void updateAgent(agent.id, { modelOverride: e.target.value || null })
                  }
                  className="max-w-[220px] rounded border border-white/10 bg-[#0d1118] px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="">Global ({settings.globalModel})</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id} {m.isFree ? '(Free)' : ''}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    selectAgent(agent.id);
                    setActiveNav('office');
                    setCameraMode('focusOffice', agent.id);
                  }}
                  className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
                >
                  Inspect in 3D Office
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
