import { NextRequest, NextResponse } from 'next/server';
import {
  WorkspaceSecurityError,
  listWorkspaceFiles,
  readWorkspaceFile,
} from '@/lib/server/workspace-tools';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const filePath = req.nextUrl.searchParams.get('path');

  try {
    if (filePath) {
      const file = readWorkspaceFile(filePath);
      return NextResponse.json({ ok: true, file });
    }
    const files = listWorkspaceFiles();
    return NextResponse.json({ ok: true, files });
  } catch (err: unknown) {
    if (err instanceof WorkspaceSecurityError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : 'Workspace file access failed';
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
