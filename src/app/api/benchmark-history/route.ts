import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import {
  summarizeBenchmarkHistoryEntry,
  type BenchmarkHistoryReport,
  type BenchmarkHistorySummary,
} from '@/lib/benchmarkHistory';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const BENCHMARK_HISTORY_DIR = 'benchmark-history';
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+\.json$/;

function resolveHistoryDir(): string {
  return path.join(/*turbopackIgnore: true*/ process.cwd(), BENCHMARK_HISTORY_DIR);
}

function resolveSafeHistoryPath(historyDir: string, id: string): string | null {
  const base = path.basename(id);
  if (base !== id || !SAFE_FILENAME_RE.test(base)) return null;
  const resolved = path.resolve(historyDir, base);
  if (!resolved.startsWith(path.resolve(historyDir) + path.sep)) return null;
  return resolved;
}

function buildUniqueFilename(historyDir: string, savedAt: string, suiteId: string): string {
  const safeStamp = savedAt.replace(/[:.]/g, '-').replace(/[^a-zA-Z0-9_-]/g, '') || 'benchmark';
  const safeSuite = suiteId.replace(/[^a-zA-Z0-9_-]/g, '') || 'suite';
  const base = `${safeStamp}_${safeSuite}`;
  let candidate = `${base}.json`;
  let suffix = 2;
  while (fs.existsSync(path.join(historyDir, candidate))) {
    candidate = `${base}-${suffix++}.json`;
  }
  return candidate;
}

function isValidReport(value: unknown): value is BenchmarkHistoryReport {
  if (!value || typeof value !== 'object') return false;
  const report = value as Partial<BenchmarkHistoryReport>;
  return Boolean(
    typeof report.savedAt === 'string' &&
      report.suite &&
      typeof report.suite.id === 'string' &&
      typeof report.suite.label === 'string' &&
      report.inputs &&
      Array.isArray(report.profiles) &&
      Array.isArray(report.results),
  );
}

export async function GET(request: NextRequest) {
  const historyDir = resolveHistoryDir();
  const id = request.nextUrl.searchParams.get('id');

  if (id !== null) {
    const filePath = resolveSafeHistoryPath(historyDir, id);
    if (!filePath) {
      return NextResponse.json({ error: 'Invalid benchmark history id.' }, { status: 400 });
    }
    if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
      return NextResponse.json({ error: 'Benchmark history entry not found.' }, { status: 404 });
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ filePath, 'utf8')) as unknown;
      if (!isValidReport(parsed)) {
        return NextResponse.json({ error: 'Benchmark history file is invalid.' }, { status: 422 });
      }
      return NextResponse.json({
        id,
        relPath: `${BENCHMARK_HISTORY_DIR}/${id}`,
        entry: parsed,
      });
    } catch {
      return NextResponse.json({ error: 'Could not read benchmark history entry.' }, { status: 500 });
    }
  }

  if (!fs.existsSync(/*turbopackIgnore: true*/ historyDir)) {
    return NextResponse.json({ dir: BENCHMARK_HISTORY_DIR, entries: [] as BenchmarkHistorySummary[] });
  }

  const files = fs.readdirSync(/*turbopackIgnore: true*/ historyDir, { withFileTypes: true });
  const entries: BenchmarkHistorySummary[] = [];
  for (const file of files) {
    if (!file.isFile() || !SAFE_FILENAME_RE.test(file.name)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ path.join(historyDir, file.name), 'utf8')) as unknown;
      if (!isValidReport(parsed)) continue;
      entries.push(
        summarizeBenchmarkHistoryEntry(file.name, `${BENCHMARK_HISTORY_DIR}/${file.name}`, parsed),
      );
    } catch {
      // Ignore unreadable or non-benchmark JSON files.
    }
  }
  entries.sort((a, b) => b.savedAt.localeCompare(a.savedAt) || b.id.localeCompare(a.id));

  return NextResponse.json({ dir: BENCHMARK_HISTORY_DIR, entries });
}

export async function POST(request: NextRequest) {
  let payload: { report?: unknown };
  try {
    payload = (await request.json()) as { report?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!isValidReport(payload?.report)) {
    return NextResponse.json({ error: 'Missing or invalid benchmark report payload.' }, { status: 400 });
  }

  const historyDir = resolveHistoryDir();
  fs.mkdirSync(historyDir, { recursive: true });
  const report = payload.report;
  const id = buildUniqueFilename(historyDir, report.savedAt, report.suite.id);
  const relPath = `${BENCHMARK_HISTORY_DIR}/${id}`;
  fs.writeFileSync(path.join(historyDir, id), JSON.stringify(report, null, 2), 'utf8');

  return NextResponse.json(
    {
      ok: true,
      id,
      relPath,
      summary: summarizeBenchmarkHistoryEntry(id, relPath, report),
    },
    { status: 201 },
  );
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Missing benchmark history id.' }, { status: 400 });
  }

  const historyDir = resolveHistoryDir();
  const filePath = resolveSafeHistoryPath(historyDir, id);
  if (!filePath) {
    return NextResponse.json({ error: 'Invalid benchmark history id.' }, { status: 400 });
  }
  if (fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
    fs.unlinkSync(/*turbopackIgnore: true*/ filePath);
  }
  return NextResponse.json({ ok: true, id });
}
