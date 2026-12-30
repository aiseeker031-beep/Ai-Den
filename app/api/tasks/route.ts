import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createTaskRecord, startTaskExecution } from '@/lib/server/orchestrator';
import { loadStore } from '@/lib/server/store';

export const dynamic = 'force-dynamic';

const CreateTaskSchema = z.object({
  title: z.string().trim().min(3, 'Task title must be at least 3 characters').max(140),
  description: z.string().trim().min(5, 'Task description must be at least 5 characters').max(4000),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('high'),
  projectId: z.string().optional(),
  autoStart: z.boolean().default(true),
});

export async function GET() {
  const store = loadStore();
  return NextResponse.json({ tasks: store.tasks });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CreateTaskSchema.parse(body);

    const task = createTaskRecord({
      title: parsed.title,
      description: parsed.description,
      priority: parsed.priority,
      projectId: parsed.projectId,
    });

    let execution: { started: boolean; reason?: string } = { started: false };
    if (parsed.autoStart) {
      execution = startTaskExecution(task.id);
    }

    return NextResponse.json({ ok: true, task, execution }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { ok: false, error: err.issues[0]?.message || 'Invalid task payload' },
        { status: 400 },
      );
    }
    const message = err instanceof Error ? err.message : 'Failed to create task';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
