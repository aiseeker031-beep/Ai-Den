import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  WorkspaceSecurityError,
  resolveApprovalRequest,
} from '@/lib/server/workspace-tools';

export const dynamic = 'force-dynamic';

const DecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().max(400).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = DecisionSchema.parse(body);

    const result = resolveApprovalRequest(id, parsed.decision, parsed.note);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    if (err instanceof WorkspaceSecurityError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : 'Failed to process approval decision';
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
