import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createProject, loadStore } from '@/lib/server/store';

export const dynamic = 'force-dynamic';

const CreateProjectSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(4).max(500),
  workspaceSubdir: z.string().trim().default('.'),
  allowedChecks: z.array(z.enum(['lint', 'test', 'build'])).default(['lint', 'test', 'build']),
});

export async function GET() {
  return NextResponse.json({ projects: loadStore().projects });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CreateProjectSchema.parse(body);
    const project = createProject(parsed);
    return NextResponse.json({ ok: true, project }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create project';
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
