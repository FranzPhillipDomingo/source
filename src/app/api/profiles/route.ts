import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { isBottomFanMod, isCaseLayoutId, isFanDirection, readFanHardware } from '@/lib/fanHardware';
import { isProfileCategory, loadProfile, type NativeFanControlConfig, type ProfileDefinition } from '@/lib/fanProfiles';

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
  'stable/2.1.0-aerodeck/fancontrol-b4-matx.json': { id: 'stable210Aerodeck', label: '2.1.0-aerodeck' },
  'stable/2.1.0-lite-aerodeck/fancontrol-b4-matx.json': { id: 'stable210LiteAerodeck', label: '2.1.0-lite-aerodeck' },
  'stable/2.0.2-gen2-opt/fancontrol-b4-matx.json': { id: 'stable202Gen2Opt', label: '2.0.2-gen2-opt' },
  'stable/2.0.2-lite-aerodeck/fancontrol-b4-matx.json': { id: 'stable202LiteAerodeck', label: '2.0.2-lite-aerodeck' },
  'stable/2.0.0-aerodeck/fancontrol-b4-matx.json': { id: 'stable200Aerodeck', label: '2.0.0-aerodeck' },
  'stable/2.0.0-lite-aerodeck/fancontrol-b4-matx.json': { id: 'stable200LiteAerodeck', label: '2.0.0-lite-aerodeck' },
  'stable/1.7.0-aerodeck/fancontrol-b4-matx.json': { id: 'stable170Aerodeck', label: '1.7.0-aerodeck' },
  'stable/1.7.0-lite-aerodeck/fancontrol-b4-matx.json': { id: 'stable170LiteAerodeck', label: '1.7.0-lite-aerodeck' },
  'stable/1.5.0-aerodeck/fancontrol-b4-matx.json': { id: 'stable150Aerodeck', label: '1.5.0-aerodeck' },
  'stable/1.5.0-lite-aerodeck/fancontrol-b4-matx.json': { id: 'stable150LiteAerodeck', label: '1.5.0-lite-aerodeck' },
  'stable/1.1.5-aerodeck/fancontrol-b4-matx.json': { id: 'stable115Aerodeck', label: '1.1.5-aerodeck' },
  'stable/1.1.5-lite-aerodeck/fancontrol-b4-matx.json': { id: 'stable115LiteAerodeck', label: '1.1.5-lite-aerodeck' },
  'stable/1.1.0-aerodeck/fancontrol-b4-matx.json': { id: 'stable110Aerodeck', label: '1.1.0-aerodeck' },
  'stable/1.1.0-lite-aerodeck/fancontrol-b4-matx.json': { id: 'stable110LiteAerodeck', label: '1.1.0-lite-aerodeck' },
  'stable/1.1.0/fancontrol-b4-matx.json': { id: 'stable110', label: '1.1.0' },
  'stable/1.1.0-lite/fancontrol-b4-matx.json': { id: 'stable110Lite', label: '1.1.0-lite' },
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
  if (base.endsWith('.hardware.json')) return true;
  if (/^(package(-lock)?|tsconfig)\b/i.test(base)) return true;
  if (/^(fc-alpha\d*-|backup-)/i.test(base)) return true;
  if (relPath.startsWith('testing/') || relPath.startsWith('benchmark-history/')) return true;
  return false;
}

function labelForCustomProfile(relPath: string): string {
  const parts = relPath.split('/');
  if (parts.length >= 3 && (parts[0] === 'beta' || parts[0] === 'stable' || parts[0] === 'alpha')) {
    return `${parts[1]} (${parts[0]})`;
  }
  return relPath;
}

function readProfileHardware(root: string, relPath: string) {
  const sidecarPath = path.join(root, relPath.replace(/\.json$/, '.hardware.json'));
  if (!fs.existsSync(sidecarPath)) return undefined;
  const { label, baseProfileId, layout, radiatorDirection, topDirection, bottomMod, bottomSpacers, category, fans } = JSON.parse(fs.readFileSync(sidecarPath, 'utf8')) as {
    label?: unknown;
    baseProfileId?: unknown;
    layout?: unknown;
    radiatorDirection?: unknown;
    topDirection?: unknown;
    bottomMod?: unknown;
    bottomSpacers?: unknown;
    category?: unknown;
    fans?: unknown;
  };
  if ((label !== undefined && (typeof label !== 'string' || !label.trim())) ||
    (baseProfileId !== undefined && (typeof baseProfileId !== 'string' || !baseProfileId.trim())) ||
    (layout !== undefined && !isCaseLayoutId(layout)) ||
    (radiatorDirection !== undefined && !isFanDirection(radiatorDirection)) ||
    (topDirection !== undefined && !isFanDirection(topDirection)) ||
    (bottomMod !== undefined && !isBottomFanMod(bottomMod)) ||
    (bottomSpacers !== undefined && typeof bottomSpacers !== 'boolean') ||
    (category !== undefined && !isProfileCategory(category)) ||
    (fans === undefined && radiatorDirection === undefined && topDirection === undefined && bottomMod === undefined && bottomSpacers === undefined && category === undefined && layout === undefined)) {
    throw new Error('Invalid fan hardware profile metadata.');
  }
  return {
    label: label?.trim(),
    baseProfileId: baseProfileId?.trim(),
    caseLayout: layout,
    radiatorDirection,
    topDirection,
    bottomMod,
    bottomSpacers,
    category,
    fanHardware: fans !== undefined ? readFanHardware(fans) : undefined,
  };
}

function collectFiles(root: string, relDir: string, out: FileEntry[], maxDepth = 5, depth = 0) {
  const full = path.join(root, relDir);
  if (!fs.existsSync(full) || depth > maxDepth) return;
  const entries = fs.readdirSync(full, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === '.next' || entry.name === 'benchmark-history') continue;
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
      const sidecar = readProfileHardware(cwd, file.relPath);
      const label = sidecar?.label ?? mapped?.label ?? labelForCustomProfile(file.relPath);
      const metadata = sidecar && {
        baseProfileId: sidecar.baseProfileId,
        ...(sidecar.fanHardware ? { fanHardware: sidecar.fanHardware } : {}),
        ...(sidecar.caseLayout ? { caseLayout: sidecar.caseLayout } : {}),
        ...(sidecar.radiatorDirection ? { radiatorDirection: sidecar.radiatorDirection } : {}),
        ...(sidecar.topDirection ? { topDirection: sidecar.topDirection } : {}),
        ...(sidecar.bottomMod ? { bottomMod: sidecar.bottomMod } : {}),
        ...(sidecar.bottomSpacers ? { bottomSpacers: sidecar.bottomSpacers } : {}),
        ...(sidecar.category ? { category: sidecar.category } : {}),
      };
      const definition = loadProfile(id, label, parsed.FanControl, metadata);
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
      if (raw === betaEntry.raw && !definition.fanHardware) {
        profileSources.push({
          id: 'profileAlpha',
          label: `${betaEntry.definition.label} [root mirror]`,
          relPath,
          curveCount: definition.curves.length,
        });
        continue;
      }
      // Keep a locally edited or hardware-specific copy available as an override.
      const rootDef: ProfileDefinition = {
        ...definition,
        id: 'custom:profile alpha.json',
        label: definition.fanHardware ? definition.label : 'profile alpha.json (local override)',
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
