import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';

export const runtime = 'nodejs';

interface FileEntry {
  relPath: string;
  sizeBytes: number;
}

function collectFiles(root: string, relDir: string, out: FileEntry[], maxDepth = 2, depth = 0) {
  const full = path.join(root, relDir);
  if (!fs.existsSync(full) || depth > maxDepth) return;
  const entries = fs.readdirSync(full, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === '.next') continue;
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      collectFiles(root, rel, out, maxDepth, depth + 1);
    } else if (/\.(json|md|csv|html|png)$/i.test(entry.name)) {
      const stat = fs.statSync(path.join(root, rel));
      out.push({ relPath: rel, sizeBytes: stat.size });
    }
  }
}

export async function GET() {
  const cwd = process.cwd();
  const files: FileEntry[] = [];
  collectFiles(cwd, '', files, 3, 0);
  files.sort((a, b) => a.relPath.localeCompare(b.relPath));

  return NextResponse.json({
    workspace: cwd,
    files,
  });
}
