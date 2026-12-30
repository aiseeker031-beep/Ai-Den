import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { computeLineDiff } from '../diff';
import type { ApprovalRequest, ToolCallRecord } from '../types';
import {
  createApprovalRequest,
  loadStore,
  mutateStore,
  recordAndBroadcastEvent,
  recordToolCall,
} from './store';

const execFileAsync = promisify(execFile);

export const ALLOWED_CHECK_SCRIPTS = ['lint', 'test', 'build'] as const;
export type AllowedCheckName = (typeof ALLOWED_CHECK_SCRIPTS)[number];

export class WorkspaceSecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkspaceSecurityError';
  }
}

export function getWorkspaceRoot(): string {
  const configured = process.env.WORKSPACE_ROOT || './workspace';
  return path.resolve(process.cwd(), configured);
}

/**
 * Ensures WORKSPACE_ROOT exists and seeds a realistic starter project if completely empty,
 * so real workspace reads, diff proposals, approvals, and permitted npm lint/test/build checks work out of the box.
 */
export function ensureWorkspaceInitialized(): string {
  const root = getWorkspaceRoot();
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
  const pkgPath = path.join(root, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    const srcDir = path.join(root, 'src');
    const testsDir = path.join(root, 'tests');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.mkdirSync(testsDir, { recursive: true });

    fs.writeFileSync(
      pkgPath,
      JSON.stringify(
        {
          name: 'agent-hq-sample-workspace',
          version: '1.0.0',
          private: true,
          type: 'module',
          scripts: {
            lint: 'node -e "import(\'./src/auth.mjs\').then(() => console.log(\'Lint OK: syntax and exports valid\'))"',
            test: 'node --test tests/auth.test.mjs',
            build: 'node -e "import(\'node:fs\').then(fs => { fs.mkdirSync(\'dist\', { recursive: true }); fs.copyFileSync(\'src/auth.mjs\', \'dist/auth.mjs\'); console.log(\'Build OK: dist/auth.mjs emitted\'); })"',
          },
        },
        null,
        2,
      ) + '\n',
      'utf8',
    );

    fs.writeFileSync(
      path.join(srcDir, 'auth.mjs'),
      `import crypto from 'node:crypto';

/**
 * Hash a password with a per-user 16-byte random salt using scrypt.
 */
export function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return \`\${salt}:\${derived}\`;
}

/**
 * Verify a candidate password against a stored salt:hash string using constant-time equality.
 */
export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/**
 * Validate email formatting prior to authentication.
 */
export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email.trim());
}
`,
      'utf8',
    );

    fs.writeFileSync(
      path.join(srcDir, 'login.html'),
      `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Workspace Login</title>
  </head>
  <body>
    <main>
      <h1>Sign in to your account</h1>
      <form method="post" action="/api/login">
        <label for="email">Email</label>
        <input id="email" name="email" type="email" required />
        <label for="password">Password</label>
        <input id="password" name="password" type="password" minlength="8" required />
        <button type="submit">Sign In</button>
      </form>
    </main>
  </body>
</html>
`,
      'utf8',
    );

    fs.writeFileSync(
      path.join(testsDir, 'auth.test.mjs'),
      `import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, isValidEmail } from '../src/auth.mjs';

test('hashes and verifies valid passwords', () => {
  const hash = hashPassword('Str0ngPass!2026');
  assert.equal(verifyPassword('Str0ngPass!2026', hash), true);
  assert.equal(verifyPassword('WrongPass!2026', hash), false);
});

test('rejects short passwords', () => {
  assert.throws(() => hashPassword('short'), /at least 8 characters/);
});

test('validates email addresses', () => {
  assert.equal(isValidEmail('engineer@agenthq.dev'), true);
  assert.equal(isValidEmail('not-an-email'), false);
});
`,
      'utf8',
    );

    fs.writeFileSync(
      path.join(root, 'README.md'),
      `# Auth Starter Workspace

This directory is the sandboxed \`WORKSPACE_ROOT\` managed by AGENT HQ.
AI agents can read files here, propose diffs for human approval, and run whitelisted checks (\`npm run lint\`, \`npm run test\`, \`npm run build\`).
`,
      'utf8',
    );
  }
  return root;
}

/**
 * Strictly confines any relative file path to WORKSPACE_ROOT.
 * Blocks absolute paths, null bytes, traversal (`..`), and symlink escapes.
 */
export function resolveSafeWorkspacePath(relativePath: string): {
  rootRealPath: string;
  targetPath: string;
  normalizedRel: string;
} {
  if (typeof relativePath !== 'string' || relativePath.trim() === '') {
    throw new WorkspaceSecurityError('Path must be a non-empty relative string.');
  }
  if (relativePath.includes('\0')) {
    throw new WorkspaceSecurityError('Null bytes are not permitted in workspace paths.');
  }
  if (path.isAbsolute(relativePath)) {
    throw new WorkspaceSecurityError(
      `Absolute paths are forbidden outside WORKSPACE_ROOT: ${relativePath}`,
    );
  }

  const root = ensureWorkspaceInitialized();
  const rootRealPath = fs.realpathSync(root);
  const resolved = path.resolve(rootRealPath, relativePath);

  if (resolved !== rootRealPath && !resolved.startsWith(rootRealPath + path.sep)) {
    throw new WorkspaceSecurityError(
      `Access denied: path "${relativePath}" escapes configured WORKSPACE_ROOT.`,
    );
  }

  // Symlink escape protection: walk up to nearest existing ancestor and verify realpath
  let probe = resolved;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  if (fs.existsSync(probe)) {
    const realProbe = fs.realpathSync(probe);
    if (realProbe !== rootRealPath && !realProbe.startsWith(rootRealPath + path.sep)) {
      throw new WorkspaceSecurityError(
        `Access denied: symlink target for "${relativePath}" resolves outside WORKSPACE_ROOT.`,
      );
    }
  }

  const normalizedRel = path.relative(rootRealPath, resolved).replace(/\\/g, '/');
  return { rootRealPath, targetPath: resolved, normalizedRel };
}

export interface WorkspaceFileEntry {
  path: string;
  type: 'file' | 'directory';
  size: number;
  updatedAt: string;
}

const IGNORED_DIRS = new Set(['node_modules', '.git', '.next', 'dist']);

export function listWorkspaceFiles(subPath = '.'): WorkspaceFileEntry[] {
  const { targetPath, rootRealPath } =
    subPath === '.' || subPath === ''
      ? {
          rootRealPath: fs.realpathSync(ensureWorkspaceInitialized()),
          targetPath: fs.realpathSync(ensureWorkspaceInitialized()),
        }
      : resolveSafeWorkspacePath(subPath);

  const entries: WorkspaceFileEntry[] = [];

  function walk(dir: string, depth: number) {
    if (depth > 5) return;
    const dirents = fs.readdirSync(dir, { withFileTypes: true });
    for (const d of dirents) {
      if (IGNORED_DIRS.has(d.name)) continue;
      const full = path.join(dir, d.name);
      // Skip symlinks pointing outside workspace
      let realFull: string;
      try {
        realFull = fs.realpathSync(full);
      } catch {
        continue;
      }
      if (realFull !== rootRealPath && !realFull.startsWith(rootRealPath + path.sep)) {
        continue;
      }
      const stat = fs.statSync(realFull);
      const rel = path.relative(rootRealPath, full).replace(/\\/g, '/');
      entries.push({
        path: rel,
        type: d.isDirectory() ? 'directory' : 'file',
        size: stat.size,
        updatedAt: stat.mtime.toISOString(),
      });
      if (d.isDirectory()) {
        walk(full, depth + 1);
      }
    }
  }

  walk(targetPath, 0);
  entries.sort((a, b) => a.path.localeCompare(b.path));
  return entries;
}

export function readWorkspaceFile(relativePath: string): {
  path: string;
  content: string;
  size: number;
} {
  const { targetPath, normalizedRel } = resolveSafeWorkspacePath(relativePath);
  if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
    throw new Error(`Workspace file not found: ${normalizedRel}`);
  }
  const stat = fs.statSync(targetPath);
  if (stat.size > 512_000) {
    throw new Error(`File exceeds 512 KB read limit: ${normalizedRel}`);
  }
  const content = fs.readFileSync(targetPath, 'utf8');
  return { path: normalizedRel, content, size: stat.size };
}

export function proposeWorkspaceFileChange(params: {
  relativePath: string;
  proposedContent: string;
  summary: string;
  agentId: string;
  taskId?: string;
  stepId?: string;
}): { approval: ApprovalRequest; toolCall: ToolCallRecord } {
  const { targetPath, normalizedRel } = resolveSafeWorkspacePath(params.relativePath);
  const exists = fs.existsSync(targetPath) && !fs.statSync(targetPath).isDirectory();
  const originalContent = exists ? fs.readFileSync(targetPath, 'utf8') : '';
  const diffResult = computeLineDiff(originalContent, params.proposedContent, normalizedRel);

  const actionType = exists ? 'file_modify' : 'file_create';
  const approval = createApprovalRequest({
    taskId: params.taskId,
    stepId: params.stepId,
    agentId: params.agentId,
    actionType,
    title: `${exists ? 'Modify' : 'Create'} ${normalizedRel}`,
    description: params.summary || `Proposed change to ${normalizedRel} (+${diffResult.additions} / -${diffResult.deletions})`,
    filePath: normalizedRel,
    originalContent,
    proposedContent: params.proposedContent,
    diff: diffResult.unified,
  });

  const toolCall = recordToolCall({
    taskId: params.taskId,
    agentId: params.agentId,
    tool: exists ? 'propose_file_modify' : 'propose_file_create',
    args: { path: normalizedRel, additions: diffResult.additions, deletions: diffResult.deletions },
    status: 'pending_approval',
    output: `Approval ${approval.id} created for ${normalizedRel}`,
  });

  return { approval, toolCall };
}

export function resolveApprovalRequest(
  approvalId: string,
  decision: 'approved' | 'rejected',
  decisionNote?: string,
): { approval: ApprovalRequest; appliedPath?: string } {
  const store = loadStore();
  const existing = store.approvals.find((a) => a.id === approvalId);
  if (!existing) {
    throw new Error(`Approval request not found: ${approvalId}`);
  }
  if (existing.status !== 'pending') {
    return { approval: structuredClone(existing) };
  }

  let appliedPath: string | undefined;

  if (decision === 'approved' && (existing.actionType === 'file_create' || existing.actionType === 'file_modify')) {
    if (!existing.filePath || typeof existing.proposedContent !== 'string') {
      throw new Error('Approval request is missing file path or proposed content.');
    }
    const { targetPath, normalizedRel } = resolveSafeWorkspacePath(existing.filePath);
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(targetPath, existing.proposedContent, 'utf8');
    appliedPath = normalizedRel;

    recordToolCall({
      taskId: existing.taskId,
      agentId: existing.agentId,
      tool: 'apply_approved_file_change',
      args: { approvalId, path: normalizedRel },
      status: 'approved',
      output: `Applied approved changes to ${normalizedRel}`,
      completedAt: new Date().toISOString(),
    });
  } else if (decision === 'rejected') {
    recordToolCall({
      taskId: existing.taskId,
      agentId: existing.agentId,
      tool: 'reject_file_change',
      args: { approvalId, path: existing.filePath },
      status: 'rejected',
      output: decisionNote || 'Rejected by operator',
      completedAt: new Date().toISOString(),
    });
  }

  const updated = mutateStore((s) => {
    const item = s.approvals.find((a) => a.id === approvalId)!;
    item.status = decision;
    item.decidedAt = new Date().toISOString();
    item.decisionNote = decisionNote;
    return structuredClone(item);
  });

  recordAndBroadcastEvent({
    type: 'approval_resolved',
    approvalId,
    status: decision,
    taskId: updated.taskId,
  });

  return { approval: updated, appliedPath };
}

export interface ProjectCheckResult {
  checkName: AllowedCheckName;
  command: string;
  passed: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
}

/**
 * Executes ONLY explicitly whitelisted npm scripts (`lint`, `test`, `build`) inside WORKSPACE_ROOT.
 * Never uses shell interpolation (`shell: false`).
 */
export async function runPermittedWorkspaceCheck(
  checkName: AllowedCheckName,
  agentId: string,
  taskId?: string,
): Promise<ProjectCheckResult> {
  if (!ALLOWED_CHECK_SCRIPTS.includes(checkName)) {
    throw new WorkspaceSecurityError(`Command "${checkName}" is not in the permitted check registry.`);
  }

  const store = loadStore();
  if (!store.settings.allowedChecks.includes(checkName)) {
    throw new WorkspaceSecurityError(
      `Check "npm run ${checkName}" is currently disabled in project permission settings.`,
    );
  }

  const root = ensureWorkspaceInitialized();
  const pkgPath = path.join(root, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { scripts?: Record<string, string> };
  if (!pkg.scripts || !pkg.scripts[checkName]) {
    throw new Error(`Workspace package.json does not define a "${checkName}" script.`);
  }

  const startedAt = Date.now();
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  try {
    const { stdout, stderr } = await execFileAsync(npmCmd, ['run', checkName], {
      cwd: root,
      timeout: 45_000,
      maxBuffer: 512 * 1024,
      shell: false,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        NODE_ENV: 'test',
      },
    });
    const durationMs = Date.now() - startedAt;
    const result: ProjectCheckResult = {
      checkName,
      command: `npm run ${checkName}`,
      passed: true,
      exitCode: 0,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      durationMs,
    };

    recordToolCall({
      taskId,
      agentId,
      tool: 'run_project_check',
      args: { checkName },
      status: 'executed',
      output: result.stdout || 'Passed with exit code 0',
      completedAt: new Date().toISOString(),
    });
    recordAndBroadcastEvent({
      type: 'tool_executed',
      agentId,
      taskId,
      tool: `npm run ${checkName}`,
      status: 'passed',
      summary: `Passed in ${durationMs}ms`,
    });

    return result;
  } catch (err: unknown) {
    const durationMs = Date.now() - startedAt;
    const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
    const result: ProjectCheckResult = {
      checkName,
      command: `npm run ${checkName}`,
      passed: false,
      exitCode: typeof e.code === 'number' ? e.code : 1,
      stdout: (e.stdout || '').trim(),
      stderr: (e.stderr || e.message || 'Check failed').trim(),
      durationMs,
    };

    recordToolCall({
      taskId,
      agentId,
      tool: 'run_project_check',
      args: { checkName },
      status: 'failed',
      output: result.stdout,
      error: result.stderr,
      completedAt: new Date().toISOString(),
    });
    recordAndBroadcastEvent({
      type: 'tool_executed',
      agentId,
      taskId,
      tool: `npm run ${checkName}`,
      status: 'failed',
      summary: `Failed (exit ${result.exitCode})`,
    });

    return result;
  }
}
