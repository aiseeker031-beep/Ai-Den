import { NextRequest, NextResponse } from 'next/server';
import { loadStore, mutateStore } from '@/lib/server/store';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const store = loadStore();
  const task = store.tasks.find((t) => t.id === id);
  if (!task) {
    return NextResponse.json({ error: 'Task not found' }, { status: 404 });
  }

  return NextResponse.json({
    task,
    artifacts: store.artifacts.filter((a) => a.taskId === id),
    messages: store.messages.filter((m) => m.taskId === id),
    approvals: store.approvals.filter((a) => a.taskId === id),
    events: store.events.filter((e) => 'taskId' in e && e.taskId === id),
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const removed = mutateStore((store) => {
    const idx = store.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    store.tasks.splice(idx, 1);
    return true;
  });

  if (!removed) {
    return NextResponse.json({ error: 'Task not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
