import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { submitCoarenaFeedback } from '@/lib/server/coarena';
import { recordFeedback } from '@/lib/server/store';

export const dynamic = 'force-dynamic';

const FeedbackSchema = z.object({
  requestId: z.string().trim().min(1),
  rating: z.enum(['up', 'down']),
  taskId: z.string().optional(),
  agentId: z.string().optional(),
  messageId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = FeedbackSchema.parse(body);

    const providerResult = await submitCoarenaFeedback(parsed.requestId, parsed.rating);
    const saved = recordFeedback({
      requestId: parsed.requestId,
      taskId: parsed.taskId,
      agentId: parsed.agentId,
      messageId: parsed.messageId,
      rating: parsed.rating,
      submittedToProvider: providerResult.submitted,
      providerStatus: providerResult.statusText,
    });

    return NextResponse.json({ ok: true, feedback: saved, providerResult });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to record feedback';
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
