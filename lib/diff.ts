export interface DiffLine {
  type: 'context' | 'add' | 'remove';
  oldLine?: number;
  newLine?: number;
  text: string;
}

export interface DiffResult {
  lines: DiffLine[];
  additions: number;
  deletions: number;
  unified: string;
}

/**
 * Pure LCS-based line diff for readable workspace file change previews.
 */
export function computeLineDiff(
  originalContent: string,
  proposedContent: string,
  filePath = 'file',
): DiffResult {
  const oldLines = originalContent === '' ? [] : originalContent.split('\n');
  const newLines = proposedContent === '' ? [] : proposedContent.split('\n');

  const m = oldLines.length;
  const n = newLines.length;

  // Guard very large files with simple prefix/suffix diff to keep O(1) memory
  if (m * n > 250_000) {
    const lines: DiffLine[] = [
      ...oldLines.map((text, idx) => ({ type: 'remove' as const, oldLine: idx + 1, text })),
      ...newLines.map((text, idx) => ({ type: 'add' as const, newLine: idx + 1, text })),
    ];
    return {
      lines,
      additions: n,
      deletions: m,
      unified: formatUnified(filePath, lines),
    };
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (oldLines[i] === newLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let additions = 0;
  let deletions = 0;

  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      lines.push({ type: 'context', oldLine: i + 1, newLine: j + 1, text: oldLines[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'remove', oldLine: i + 1, text: oldLines[i] });
      deletions++;
      i++;
    } else {
      lines.push({ type: 'add', newLine: j + 1, text: newLines[j] });
      additions++;
      j++;
    }
  }

  while (i < m) {
    lines.push({ type: 'remove', oldLine: i + 1, text: oldLines[i] });
    deletions++;
    i++;
  }
  while (j < n) {
    lines.push({ type: 'add', newLine: j + 1, text: newLines[j] });
    additions++;
    j++;
  }

  return {
    lines,
    additions,
    deletions,
    unified: formatUnified(filePath, lines),
  };
}

function formatUnified(filePath: string, lines: DiffLine[]): string {
  const header = [`--- a/${filePath}`, `+++ b/${filePath}`];
  const body = lines.map((line) => {
    if (line.type === 'add') return `+ ${line.text}`;
    if (line.type === 'remove') return `- ${line.text}`;
    return `  ${line.text}`;
  });
  return [...header, ...body].join('\n');
}
