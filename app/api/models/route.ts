import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { fetchCoarenaModels, runCoarenaCompletion } from '@/lib/server/coarena';
import { updateSettings } from '@/lib/server/store';

export const dynamic = 'force-dynamic';

const ModelActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('select'),
    modelId: z.string().min(1).max(160),
  }),
  z.object({
    action: z.literal('refresh'),
  }),
  z.object({
    action: z.literal('test'),
    modelId: z.string().min(1).max(160).optional(),
  }),
]);

export async function GET(req: NextRequest) {
  const force = req.nextUrl.searchParams.get('refresh') === '1';
  const result = await fetchCoarenaModels(force);
  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ModelActionSchema.parse(body);

    if (parsed.action === 'refresh') {
      const result = await fetchCoarenaModels(true);
      return NextResponse.json(result);
    }

    if (parsed.action === 'select') {
      const settings = updateSettings({ globalModel: parsed.modelId });
      const result = await fetchCoarenaModels(false);
      return NextResponse.json({ settings, ...result });
    }

    // action === 'test'
    const completion = await runCoarenaCompletion({
      model: parsed.modelId,
      systemPrompt: 'You are a concise diagnostic verifier. Reply with one short confirmation sentence.',
      userPrompt: 'Confirm that Coarena API connectivity is operational for AGENT HQ.',
      maxTokens: 80,
      temperature: 0.1,
    });
    return NextResponse.json({
      ok: true,
      model: completion.model,
      requestId: completion.requestId,
      latencyMs: completion.latencyMs,
      reply: completion.text,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Model operation failed';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
