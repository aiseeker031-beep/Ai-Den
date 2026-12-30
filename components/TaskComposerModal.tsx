'use client';

import React, { useState } from 'react';
import { Send, X } from 'lucide-react';
import { useWorkforceStore } from '@/lib/client/store';
import type { TaskPriority } from '@/lib/types';

const TASK_EXAMPLES = [
  {
    title: 'Build user authentication system with modern login UI',
    description:
      'Design an accessible dark login interface, verify password hashing and constant-time checks in src/auth.mjs, run workspace tests, audit for security issues, and verify build readiness.',
    priority: 'high' as TaskPriority,
  },
  {
    title: 'Add password strength meter and validation docs',
    description:
      'Analyze existing login form in src/login.html, propose an accessible password strength indicator, verify edge cases in tests/auth.test.mjs, and generate handover documentation.',
    priority: 'medium' as TaskPriority,
  },
];

export default function TaskComposerModal() {
  const composerOpen = useWorkforceStore((s) => s.composerOpen);
  const setComposerOpen = useWorkforceStore((s) => s.setComposerOpen);
  const submitTask = useWorkforceStore((s) => s.submitTask);
  const setActiveNav = useWorkforceStore((s) => s.setActiveNav);
  const providerStatus = useWorkforceStore((s) => s.providerStatus);
  const settings = useWorkforceStore((s) => s.settings);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!composerOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 3) {
      setError('Please enter a task title (at least 3 characters).');
      return;
    }
    if (description.trim().length < 5) {
      setError('Please describe the work you want the AI workforce to plan and execute.');
      return;
    }

    setSubmitting(true);
    const res = await submitTask({
      title: title.trim(),
      description: description.trim(),
      priority,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Failed to launch task');
      return;
    }
    setTitle('');
    setDescription('');
    setActiveNav('tasks');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-composer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-xl rounded-xl border border-white/15 bg-[#131822] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 id="task-composer-title" className="font-display text-base font-semibold text-slate-100">
              Assign New Workforce Task
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Model: {settings.globalModel} · Concurrency limit: {settings.maxConcurrency}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setComposerOpen(false)}
            aria-label="Close task composer"
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {!providerStatus.configured && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              COARENA_API_KEY is not configured on the server. Submitting will create a persistent
              task and attempt live Coarena planning, recording an explicit provider failure that
              you can inspect, retry, or reassign.
            </div>
          )}

          <div>
            <label htmlFor="task-title-input" className="block text-xs font-medium text-slate-300">
              Task Title
            </label>
            <input
              id="task-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Build a user authentication system with a modern login interface"
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0d1118] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="task-desc-input" className="block text-xs font-medium text-slate-300">
              Detailed Instructions
            </label>
            <textarea
              id="task-desc-input"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe deliverables, constraints, target workspace files, and quality checks..."
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0d1118] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="task-priority-select" className="text-xs font-medium text-slate-400">
                Priority
              </label>
              <select
                id="task-priority-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="rounded-md border border-white/10 bg-[#0d1118] px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500">Templates:</span>
              {TASK_EXAMPLES.map((ex, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setTitle(ex.title);
                    setDescription(ex.description);
                    setPriority(ex.priority);
                  }}
                  className="rounded border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-slate-300 hover:border-emerald-500/40 hover:text-white"
                >
                  Template {i + 1}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Assigning...' : 'Launch Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
