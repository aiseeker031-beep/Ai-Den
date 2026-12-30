import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { loadStore, updateSettings } from '@/lib/server/store';

export const dynamic = 'force-dynamic';

const UpdateSettingsSchema = z.object({
  globalModel: z.string().min(1).max(160).optional(),
  maxConcurrency: z.number().int().min(1).max(6).optional(),
  requireApprovalForWrites: z.boolean().optional(),
  allowedChecks: z.array(z.enum(['lint', 'test', 'build'])).optional(),
  renderQuality: z.enum(['high', 'balanced', 'low']).optional(),
  reducedMotion: z.boolean().optional(),
  prefer2DFallback: z.boolean().optional(),
  activeProjectId: z.string().optional(),
});

export async function GET() {
  return NextResponse.json({ settings: loadStore().settings });
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = UpdateSettingsSchema.parse(body);
    const settings = updateSettings(parsed);
    return NextResponse.json({ ok: true, settings });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update settings';
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
