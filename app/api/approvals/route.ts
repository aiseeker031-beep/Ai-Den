import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { loadStore } from '@/lib/server/store';
import {
  WorkspaceSecurityError,
  proposeWorkspaceFileChange,
} from '@/lib/server/workspace-tools';

export const dynamic = 'force-dynamic';

const ProposeChangeSchema = z.object({
  filePath: z.string().trim().min(1).max(260),
  proposedContent: z.string().max(250_000),
  summary: z.string().trim().min(3).max(400).default('Proposed workspace file update'),
  agentId: z.string().default('agent-frontend'),
  taskId: z.string().optional(),
});

export async function GET() {
  return NextResponse.json({ approvals: loadStore().approvals });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ProposeChangeSchema.parse(body);

    const { approval, toolCall } = proposeWorkspaceFileChange({
      relativePath: parsed.filePath,
      proposedContent: parsed.proposedContent,
      summary: parsed.summary,
      agentId: parsed.agentId,
      taskId: parsed.taskId,
    });

    return NextResponse.json({ ok: true, approval, toolCall }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof WorkspaceSecurityError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : 'Failed to create proposal';
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
