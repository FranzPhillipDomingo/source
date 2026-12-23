import { NextRequest, NextResponse } from 'next/server';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type CheckpointKind = 'benchmark' | 'autotune';

function parseKind(request: NextRequest): CheckpointKind | null {
  const kind = request.nextUrl.searchParams.get('kind');
  return kind === 'benchmark' || kind === 'autotune' ? kind : null;
}

function resolveCheckpointPath(kind: CheckpointKind): string {
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), '.run-checkpoints');
  return path.join(/*turbopackIgnore: true*/ dir, `${kind}.json`);
}

export async function GET(request: NextRequest) {
  const kind = parseKind(request);
  if (!kind) {
    return NextResponse.json({ error: 'Invalid checkpoint kind' }, { status: 400 });
  }

  const filePath = resolveCheckpointPath(kind);
  if (!existsSync(/*turbopackIgnore: true*/ filePath)) {
    return NextResponse.json({ checkpoint: null });
  }

  try {
    const raw = readFileSync(/*turbopackIgnore: true*/ filePath, 'utf8');
    const checkpoint = JSON.parse(raw);
    return NextResponse.json({ checkpoint });
  } catch {
    return NextResponse.json({ checkpoint: null });
  }
}

export async function POST(request: NextRequest) {
  const kind = parseKind(request);
  if (!kind) {
    return NextResponse.json({ error: 'Invalid checkpoint kind' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Checkpoint payload must be an object' }, { status: 400 });
  }

  const filePath = resolveCheckpointPath(kind);
  const dir = path.dirname(filePath);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

  try {
    mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    writeFileSync(/*turbopackIgnore: true*/ tmpPath, JSON.stringify(body), 'utf8');
    renameSync(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ filePath);
    return NextResponse.json({ ok: true });
  } catch (error) {
    try {
      if (existsSync(/*turbopackIgnore: true*/ tmpPath)) {
        unlinkSync(/*turbopackIgnore: true*/ tmpPath);
      }
    } catch {
      // Ignore cleanup error
    }
    const message = error instanceof Error ? error.message : 'Failed to save checkpoint';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const kind = parseKind(request);
  if (!kind) {
    return NextResponse.json({ error: 'Invalid checkpoint kind' }, { status: 400 });
  }

  const filePath = resolveCheckpointPath(kind);
  try {
    if (existsSync(/*turbopackIgnore: true*/ filePath)) {
      unlinkSync(/*turbopackIgnore: true*/ filePath);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete checkpoint';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
