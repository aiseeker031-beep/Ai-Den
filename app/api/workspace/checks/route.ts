import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  WorkspaceSecurityError,
  runPermittedWorkspaceCheck,
} from '@/lib/server/workspace-tools';

export const dynamic = 'force-dynamic';

const RunCheckSchema = z.object({
  checkName: z.enum(['lint', 'test', 'build']),
  agentId: z.string().default('agent-qa'),
  taskId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RunCheckSchema.parse(body);

    const result = await runPermittedWorkspaceCheck(
      parsed.checkName,
      parsed.agentId,
      parsed.taskId,
    );
    return NextResponse.json({ ok: true, result });
  } catch (err: unknown) {
    if (err instanceof WorkspaceSecurityError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : 'Check execution failed';
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
