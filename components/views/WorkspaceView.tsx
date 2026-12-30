'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  FileCode2,
  FolderOpen,
  Play,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useWorkforceStore } from '@/lib/client/store';

interface WorkspaceEntry {
  path: string;
  type: 'file' | 'directory';
  size: number;
  updatedAt: string;
}

interface CheckOutput {
  checkName: string;
  command: string;
  passed: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
}

export default function WorkspaceView() {
  const approvals = useWorkforceStore((s) => s.approvals);
  const decideApproval = useWorkforceStore((s) => s.decideApproval);
  const hydrate = useWorkforceStore((s) => s.hydrate);
  const settings = useWorkforceStore((s) => s.settings);
  const projects = useWorkforceStore((s) => s.projects);

  const [files, setFiles] = useState<WorkspaceEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('src/auth.mjs');
  const [fileContent, setFileContent] = useState<string>('');
  const [draftContent, setDraftContent] = useState<string>('');
  const [proposalSummary, setProposalSummary] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkOutput, setCheckOutput] = useState<CheckOutput | null>(null);
  const [runningCheck, setRunningCheck] = useState<string | null>(null);
  const [traversalInput, setTraversalInput] = useState<string>('../../package.json');
  const [traversalResult, setTraversalResult] = useState<string | null>(null);

  const loadFiles = async () => {
    const res = await fetch('/api/workspace/files', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setFiles((data.files || []).filter((f: WorkspaceEntry) => f.type === 'file'));
    }
  };

  const openFile = async (relPath: string) => {
    setSelectedPath(relPath);
    setErrorMsg(null);
    const res = await fetch(`/api/workspace/files?path=${encodeURIComponent(relPath)}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || 'Unable to read workspace file');
      return;
    }
    setFileContent(data.file.content);
    setDraftContent(data.file.content);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [listRes, fileRes] = await Promise.all([
        fetch('/api/workspace/files', { cache: 'no-store' }),
        fetch(`/api/workspace/files?path=${encodeURIComponent('src/auth.mjs')}`, {
          cache: 'no-store',
        }),
      ]);
      if (cancelled) return;
      if (listRes.ok) {
        const listData = await listRes.json();
        setFiles((listData.files || []).filter((f: WorkspaceEntry) => f.type === 'file'));
      }
      if (fileRes.ok) {
        const fileData = await fileRes.json();
        if (fileData.ok) {
          setFileContent(fileData.file.content);
          setDraftContent(fileData.file.content);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleProposeDiff = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (draftContent === fileContent) {
      setErrorMsg('Make a modification in the editor before proposing a diff.');
      return;
    }
    const res = await fetch('/api/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filePath: selectedPath,
        proposedContent: draftContent,
        summary: proposalSummary.trim() || `Update ${selectedPath}`,
        agentId: 'agent-frontend',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || 'Failed to propose diff');
      return;
    }
    setProposalSummary('');
    setStatusMsg(`Diff proposal ${data.approval.id} queued for human approval.`);
    await hydrate();
  };

  const handleDecision = async (approvalId: string, decision: 'approved' | 'rejected') => {
    setErrorMsg(null);
    const res = await decideApproval(approvalId, decision);
    if (!res.ok) {
      setErrorMsg(res.error || 'Decision failed');
      return;
    }
    setStatusMsg(`Proposal ${approvalId} ${decision}.`);
    await loadFiles();
    if (selectedPath) await openFile(selectedPath);
  };

  const handleRunCheck = async (checkName: 'lint' | 'test' | 'build') => {
    setRunningCheck(checkName);
    setErrorMsg(null);
    const res = await fetch('/api/workspace/checks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkName, agentId: checkName === 'build' ? 'agent-devops' : 'agent-qa' }),
    });
    const data = await res.json();
    setRunningCheck(null);
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || `Check ${checkName} blocked`);
      return;
    }
    setCheckOutput(data.result);
    await hydrate();
  };

  const handleTestPathBoundary = async () => {
    setTraversalResult(null);
    const res = await fetch(
      `/api/workspace/files?path=${encodeURIComponent(traversalInput)}`,
      { cache: 'no-store' },
    );
    const data = await res.json();
    setTraversalResult(`HTTP ${res.status}: ${data.error || 'Allowed'}`);
  };

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');

  return (
    <div className="h-full overflow-y-auto bg-[#0e1219] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 className="font-display text-lg font-semibold text-slate-100">
              Projects, Workspace & Approval Gate
            </h1>
            <p className="text-xs text-slate-400">
              Active project: {projects[0]?.name || 'Auth Starter Workspace'} · Strictly confined to
              WORKSPACE_ROOT
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['lint', 'test', 'build'] as const).map((chk) => {
              const allowed = settings.allowedChecks.includes(chk);
              return (
                <button
                  key={chk}
                  type="button"
                  disabled={!allowed || runningCheck !== null}
                  onClick={() => void handleRunCheck(chk)}
                  className="flex items-center gap-1.5 rounded-md border border-white/10 bg-[#151b26] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/50 disabled:opacity-40 whitespace-nowrap"
                >
                  <Play className="h-3 w-3 text-emerald-400" />
                  {runningCheck === chk ? `Running ${chk}...` : `npm run ${chk}`}
                </button>
              );
            })}
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Permitted Check Result Output */}
        {checkOutput && (
          <div className="rounded-lg border border-white/10 bg-[#131822] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-semibold text-slate-100">
                {checkOutput.command}
              </span>
              <span
                className={`font-mono ${
                  checkOutput.passed ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {checkOutput.passed ? 'PASSED' : `FAILED (exit ${checkOutput.exitCode})`} ·{' '}
                {checkOutput.durationMs}ms
              </span>
            </div>
            <pre className="mt-2.5 max-h-40 overflow-auto rounded bg-[#0a0d12] p-3 font-mono text-[11px] text-slate-300">
              {checkOutput.stdout || checkOutput.stderr || '(no output)'}
            </pre>
          </div>
        )}

        {/* Pending Diff Approvals Queue */}
        <section aria-label="Pending Approvals" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Human Approval Queue ({pendingApprovals.length} pending)
            </h2>
          </div>

          {approvals.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-[#131822] p-4 text-xs text-slate-400">
              No file change proposals yet. Edit a workspace file below and click &ldquo;Propose
              Modification&rdquo; to preview a diff and approve/reject it.
            </div>
          ) : (
            <div className="space-y-3">
              {approvals.slice(0, 8).map((appr) => (
                <div
                  key={appr.id}
                  className="rounded-lg border border-white/10 bg-[#131822] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-slate-100">{appr.title}</div>
                      <div className="text-xs text-slate-400">
                        {appr.description} · Status:{' '}
                        <span
                          className={`font-mono uppercase ${
                            appr.status === 'approved'
                              ? 'text-emerald-400'
                              : appr.status === 'rejected'
                                ? 'text-rose-400'
                                : 'text-amber-400'
                          }`}
                        >
                          {appr.status}
                        </span>
                      </div>
                    </div>

                    {appr.status === 'pending' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDecision(appr.id, 'approved')}
                          className="flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve & Apply
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDecision(appr.id, 'rejected')}
                          className="flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>

                  {appr.diff && (
                    <pre className="mt-3 max-h-56 overflow-auto rounded border border-white/5 bg-[#0a0d12] p-3 font-mono text-[11px] leading-relaxed">
                      {appr.diff.split('\n').map((line, i) => (
                        <div
                          key={i}
                          className={
                            line.startsWith('+') && !line.startsWith('+++')
                              ? 'bg-emerald-500/10 text-emerald-300'
                              : line.startsWith('-') && !line.startsWith('---')
                                ? 'bg-rose-500/10 text-rose-300'
                                : 'text-slate-400'
                          }
                        >
                          {line}
                        </div>
                      ))}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Sandboxed Workspace Explorer & Diff Proposer */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-lg border border-white/10 bg-[#131822] p-4 lg:col-span-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <FolderOpen className="h-4 w-4 text-emerald-400" />
              Workspace Files
            </div>
            <ul className="mt-3 space-y-1">
              {files.map((f) => (
                <li key={f.path}>
                  <button
                    type="button"
                    onClick={() => void openFile(f.path)}
                    className={`flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs transition-colors ${
                      selectedPath === f.path
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-mono">{f.path}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                      {f.size}B
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {/* Workspace Security Confinement Verifier */}
            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                Path Confinement Check
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Verify that paths outside WORKSPACE_ROOT are rejected.
              </p>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  aria-label="Test path boundary"
                  value={traversalInput}
                  onChange={(e) => setTraversalInput(e.target.value)}
                  className="min-w-0 flex-1 rounded border border-white/10 bg-[#0b0e14] px-2.5 py-1.5 font-mono text-xs text-slate-200"
                />
                <button
                  type="button"
                  onClick={() => void handleTestPathBoundary()}
                  className="rounded border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 whitespace-nowrap"
                >
                  Test Path
                </button>
              </div>
              {traversalResult && (
                <p className="mt-2 font-mono text-[11px] text-amber-300">{traversalResult}</p>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#131822] p-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-slate-100">
                {selectedPath}
              </span>
              <span className="text-[11px] text-slate-400">
                Edits generate a diff for explicit approval before writing to disk
              </span>
            </div>
            <textarea
              aria-label="Workspace file content editor"
              rows={13}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              className="mt-3 w-full rounded-lg border border-white/10 bg-[#0a0d12] p-3 font-mono text-xs leading-relaxed text-slate-200 focus:border-emerald-500 focus:outline-none"
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <input
                type="text"
                aria-label="Change rationale"
                value={proposalSummary}
                onChange={(e) => setProposalSummary(e.target.value)}
                placeholder="Summary of proposed change..."
                className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#0b0e14] px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleProposeDiff()}
                className="rounded-md bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap"
              >
                Propose Modification
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
