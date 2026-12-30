import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { loadStore, makeId, mutateStore } from '@/lib/server/store';
import type { AgentConfig } from '@/lib/types';

export const dynamic = 'force-dynamic';

const CreateAgentSchema = z.object({
  name: z.string().trim().min(2).max(60),
  role: z.string().trim().min(2).max(80),
  shortTitle: z.string().trim().min(2).max(24),
  department: z.string().trim().min(2).max(40).default('Specialists'),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#10b981'),
  systemPrompt: z.string().trim().min(10).max(2000),
  skills: z.array(z.string().trim().min(1)).min(1).max(8).default(['General Engineering']),
  modelOverride: z.string().nullable().optional(),
});

export async function GET() {
  return NextResponse.json({ agents: loadStore().agents });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CreateAgentSchema.parse(body);

    const agent = mutateStore((store) => {
      const idx = store.agents.length;
      const side = idx % 2 === 0 ? -1 : 1;
      const col = Math.floor((idx - 10) / 2);
      const xPos = 18 + Math.max(0, col) * 6;
      const zDesk = side < 0 ? -9.6 : 9.6;
      const zChair = side < 0 ? -8.3 : 8.3;
      const zStand = side < 0 ? -7.1 : 7.1;
      const zDoor = side < 0 ? -5.4 : 5.4;

      const created: AgentConfig = {
        id: makeId('agent'),
        name: parsed.name,
        role: parsed.role,
        shortTitle: parsed.shortTitle,
        department: parsed.department,
        accentColor: parsed.accentColor,
        systemPrompt: parsed.systemPrompt,
        skills: parsed.skills,
        enabled: true,
        modelOverride: parsed.modelOverride || null,
        status: 'Idle',
        progress: 0,
        appearance: {
          skinTone: '#d9a98b',
          hairColor: '#1f2937',
          outfitPrimary: '#1e293b',
          outfitSecondary: parsed.accentColor,
          accessory: 'badge',
          hairStyle: 'short',
        },
        office: {
          id: makeId('office'),
          label: `${parsed.shortTitle} Pod`,
          deskPosition: { x: xPos, y: 0, z: zDesk },
          chairPosition: { x: xPos, y: 0, z: zChair },
          standPosition: { x: xPos, y: 0, z: zStand },
          doorPosition: { x: xPos, y: 0, z: zDoor },
          facingAngle: side < 0 ? Math.PI : 0,
          roomBounds: { x: xPos, z: side < 0 ? -8.5 : 8.5, width: 5.4, depth: 5.6 },
          screenTheme: 'frontend',
        },
        stats: {
          tasksCompleted: 0,
          artifactsProduced: 0,
          handoffsSent: 0,
          totalTokens: 0,
          lastRequestId: null,
          avgLatencyMs: 0,
        },
      };

      store.agents.push(created);
      return created;
    });

    return NextResponse.json({ ok: true, agent }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ ok: false, error: err.issues[0]?.message }, { status: 400 });
    }
    return NextResponse.json({ ok: false, error: 'Failed to create agent' }, { status: 500 });
  }
}
