import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { mutateStore, updateAgentState } from '@/lib/server/store';

export const dynamic = 'force-dynamic';

const UpdateAgentSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  role: z.string().trim().min(2).max(80).optional(),
  systemPrompt: z.string().trim().min(10).max(2500).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  enabled: z.boolean().optional(),
  modelOverride: z.string().nullable().optional(),
  skills: z.array(z.string().trim().min(1)).max(10).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = UpdateAgentSchema.parse(body);

    const updated = updateAgentState(id, parsed);
    if (!updated) {
      return NextResponse.json({ ok: false, error: 'Agent not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, agent: updated });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update agent';
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (id === 'agent-manager') {
    return NextResponse.json(
      { ok: false, error: 'The AI Manager / Orchestrator cannot be removed.' },
      { status: 400 },
    );
  }
  const removed = mutateStore((store) => {
    const idx = store.agents.findIndex((a) => a.id === id);
    if (idx === -1) return false;
    store.agents.splice(idx, 1);
    return true;
  });

  if (!removed) {
    return NextResponse.json({ ok: false, error: 'Agent not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
