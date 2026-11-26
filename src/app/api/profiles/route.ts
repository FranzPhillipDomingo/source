import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { loadProfile, type NativeFanControlConfig, type ProfileDefinition } from '@/lib/fanProfiles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface FileEntry {
  relPath: string;
  sizeBytes: number;
}

interface DetectedProfileMeta {
  id: string;
  label: string;
  relPath: string;
  curveCount: number;
}

const CANONICAL_PROFILES: Record<string, { id: string; label: string }> = {
  'stable/1.0.0.2/fancontrol-b4-matx.json': { id: 'stable1002', label: '1.0.0.2' },
  'stable/1.0.0.2-lite/fancontrol-b4-matx.json': { id: 'stable1002Lite', label: '1.0.0.2-lite' },
  'stable/1.0.0.1/fancontrol-b4-matx.json': { id: 'stable1001', label: '1.0.0.1' },
  'stable/1.0.0.1-lite/fancontrol-b4-matx.json': { id: 'stable1001Lite', label: '1.0.0.1-lite' },
  'stable/1.0.0/fancontrol-b4-matx.json': { id: 'stable', label: '1.0.0' },
  'stable/1.0.0-lite/fancontrol-b4-matx.json': { id: 'stableLite', label: '1.0.0-lite' },
  'beta/0.1.0-beta.3/fancontrol-b4-matx.json': { id: 'beta3', label: '0.1.0-beta.3' },
  'beta/0.1.0-beta.2/fancontrol-b4-matx.json': { id: 'beta2', label: '0.1.0-beta.2' },
  'beta/0.1.0-beta.1/fancontrol-b4-matx.json': { id: 'profileAlpha', label: '0.1.0-beta.1 (profile alpha)' },
  'alpha/0.1.0-alpha.4/fancontrol-b4-matx.json': { id: 'alpha4', label: '0.1.0-alpha.4' },
  'alpha/0.1.0-alpha.3/fancontrol-b4-matx.json': { id: 'alpha3', label: '0.1.0-alpha.3' },
  'main.json': { id: 'main', label: 'main.json (baseline)' },
  'profile-average.json': { id: 'average', label: 'Intermediate Curve Profile' },
  'profile-basic.json': { id: 'basic', label: 'Basic Curve Profile (BIOS linear)' },
  'profile-amateur.json': { id: 'amateur', label: 'Amateur Curve Profile (Aggressive / Zero-RPM)' },
};

function isIgnoredProfileJson(relPath: string): boolean {
  const base = path.posix.basename(relPath);
  if (/^(package(-lock)?|tsconfig)\b/i.test(base)) return true;
  if (/^(fc-alpha\d*-|backup-)/i.test(base)) return true;
  if (relPath.startsWith('testing/')) return true;
  return false;
}

function labelForCustomProfile(relPath: string): string {
  const parts = relPath.split('/');
  if (parts.length >= 3 && (parts[0] === 'beta' || parts[0] === 'stable' || parts[0] === 'alpha')) {
    return `${parts[1]} (${parts[0]})`;
  }
  return relPath;
}

function collectFiles(root: string, relDir: string, out: FileEntry[], maxDepth = 5, depth = 0) {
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
  collectFiles(cwd, '', files, 5, 0);
  files.sort((a, b) => a.relPath.localeCompare(b.relPath));

  const parsedByPath = new Map<string, { raw: string; definition: ProfileDefinition }>();
  for (const file of files) {
    if (!file.relPath.endsWith('.json') || isIgnoredProfileJson(file.relPath)) continue;
    try {
      const raw = fs.readFileSync(path.join(cwd, file.relPath), 'utf8');
      const parsed = JSON.parse(raw) as { __VERSION__?: string; FanControl?: NativeFanControlConfig };
      if (!parsed?.FanControl?.Controls || !parsed?.FanControl?.FanCurves) continue;
      const mapped = CANONICAL_PROFILES[file.relPath];
      const id = mapped?.id ?? `custom:${file.relPath}`;
      const label = mapped?.label ?? labelForCustomProfile(file.relPath);
      const definition = loadProfile(id, label, parsed.FanControl);
      parsedByPath.set(file.relPath, { raw, definition });
    } catch {
      // Skip partial/incompatible legacy hardware configs (e.g. different PWM/sensor schema)
    }
  }

  const profiles: ProfileDefinition[] = [];
  const profileSources: DetectedProfileMeta[] = [];
  const betaPath = 'beta/0.1.0-beta.1/fancontrol-b4-matx.json';
  const rootAlphaPath = 'profile alpha.json';
  const betaEntry = parsedByPath.get(betaPath);

  for (const [relPath, { raw, definition }] of parsedByPath.entries()) {
    if (relPath === rootAlphaPath && betaEntry) {
      if (raw === betaEntry.raw) {
        profileSources.push({
          id: 'profileAlpha',
          label: `${betaEntry.definition.label} [root mirror]`,
          relPath,
          curveCount: definition.curves.length,
        });
        continue;
      }
      // If root profile alpha.json was modified locally independently of beta/, expose it as an override candidate
      const rootDef: ProfileDefinition = {
        ...definition,
        id: 'custom:profile alpha.json',
        label: 'profile alpha.json (local override)',
      };
      profiles.push(rootDef);
      profileSources.push({ id: rootDef.id, label: rootDef.label, relPath, curveCount: rootDef.curves.length });
      continue;
    }

    const effective = relPath === rootAlphaPath && !betaEntry
      ? { ...definition, id: 'profileAlpha', label: '0.1.0-beta.1 (profile alpha)' }
      : definition;
    profiles.push(effective);
    profileSources.push({
      id: effective.id,
      label: effective.label,
      relPath,
      curveCount: effective.curves.length,
    });
  }

  return NextResponse.json({
    workspace: cwd,
    files,
    profiles,
    profileSources,
  });
}
