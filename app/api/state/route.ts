import { NextResponse } from 'next/server';
import { fetchCoarenaModels } from '@/lib/server/coarena';
import { getPublicSnapshot } from '@/lib/server/store';
import { ensureWorkspaceInitialized } from '@/lib/server/workspace-tools';

export const dynamic = 'force-dynamic';

export async function GET() {
  ensureWorkspaceInitialized();
  const snapshot = getPublicSnapshot();
  const { models, status } = await fetchCoarenaModels(false);

  return NextResponse.json({
    store: snapshot,
    models,
    providerStatus: status,
  });
}
