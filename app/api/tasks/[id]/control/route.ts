import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  cancelTask,
  pauseTask,
  reassignTaskStep,
  replayRecordedTaskIn3D,
  resumeTask,
  retryTaskStep,
  simulateStepFailure,
  startTaskExecution,
} from '@/lib/server/orchestrator';

export const dynamic = 'force-dynamic';

const ControlSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start') }),
  z.object({ action: z.literal('pause') }),
  z.object({ action: z.literal('resume') }),
  z.object({ action: z.literal('cancel') }),
  z.object({ action: z.literal('retry'), stepId: z.string().optional() }),
  z.object({
    action: z.literal('reassign'),
    stepId: z.string().min(1),
    agentId: z.string().min(1),
  }),
  z.object({ action: z.literal('simulate_failure'), stepId: z.string().optional() }),
  z.object({ action: z.literal('replay_3d') }),
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = ControlSchema.parse(body);

    switch (parsed.action) {
      case 'start':
        return NextResponse.json({ ok: true, ...startTaskExecution(id) });
      case 'pause':
        pauseTask(id);
        return NextResponse.json({ ok: true });
      case 'resume':
        return NextResponse.json({ ok: true, ...resumeTask(id) });
      case 'cancel':
        cancelTask(id);
        return NextResponse.json({ ok: true });
      case 'retry':
        return NextResponse.json({ ok: true, ...retryTaskStep(id, parsed.stepId) });
      case 'reassign': {
        const res = reassignTaskStep(id, parsed.stepId, parsed.agentId);
        return NextResponse.json(res, { status: res.ok ? 200 : 400 });
      }
      case 'simulate_failure': {
        const res = simulateStepFailure(id, parsed.stepId);
        return NextResponse.json(res, { status: res.ok ? 200 : 400 });
      }
      case 'replay_3d': {
        const res = replayRecordedTaskIn3D(id);
        return NextResponse.json(res, { status: res.ok ? 200 : 400 });
      }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid task control action';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
