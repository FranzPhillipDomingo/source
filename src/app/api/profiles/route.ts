import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { isBottomFanMod, isCaseLayoutId, isFanDirection, readFanHardware } from '@/lib/fanHardware';
import { isProfileCategory, loadProfile, type NativeFanControlConfig, type ProfileDefinition } from '@/lib/fanProfiles';
import { GENERATED_PROFILES } from '@/lib/profileRegistry.generated';
import {
  SAVE_CHANNEL_META,
  applyProfileEditsToNativeConfig,
  buildHardwareSidecar,
  validateSaveSlug,
  type SaveChannel,
} from '@/lib/profileEditor';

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

// Root presets stay explicit; every stable/beta/alpha release folder registers itself automatically.
const CANONICAL_PROFILES: Record<string, { id: string; label: string }> = {
  ...Object.fromEntries(GENERATED_PROFILES.map(({ relPath, id, label }) => [relPath, { id, label }])),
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
    (label === undefined && baseProfileId === undefined && fans === undefined && radiatorDirection === undefined && topDirection === undefined && bottomMod === undefined && bottomSpacers === undefined && category === undefined && layout === undefined)) {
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
      const raw = fs.readFileSync(path.join(/*turbopackIgnore: true*/ cwd, file.relPath), 'utf8');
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

function resolveSourceTemplatePath(cwd: string, sourceRelPath?: string, sourceProfileId?: string): string {
  if (sourceRelPath && typeof sourceRelPath === 'string' && !sourceRelPath.includes('..')) {
    const candidate = path.resolve(/*turbopackIgnore: true*/ cwd, sourceRelPath);
    if (candidate.startsWith(path.resolve(cwd) + path.sep) && fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      return candidate;
    }
  }
  if (sourceProfileId) {
    const entry = Object.entries(CANONICAL_PROFILES).find(([, meta]) => meta.id === sourceProfileId);
    if (entry) {
      const candidate = path.resolve(/*turbopackIgnore: true*/ cwd, entry[0]);
      if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) return candidate;
    }
  }
  for (const fallback of ['stable/2.3.0-extreme/fancontrol-b4-matx.json', 'main.json']) {
    const candidate = path.resolve(/*turbopackIgnore: true*/ cwd, fallback);
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) return candidate;
  }
  throw new Error('No base Fan Control JSON template found in workspace.');
}

export async function POST(request: NextRequest) {
  let payload: {
    channel?: unknown;
    slug?: unknown;
    label?: unknown;
    profile?: unknown;
    sourceProfileId?: unknown;
    sourceRelPath?: unknown;
    inheritEnvironment?: unknown;
    overwrite?: unknown;
  };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const channel = payload.channel;
  if (channel !== 'testing' && channel !== 'stable' && channel !== 'beta' && channel !== 'alpha') {
    return NextResponse.json({ error: 'Invalid save channel.' }, { status: 400 });
  }
  const slug = typeof payload.slug === 'string' ? payload.slug.trim() : '';
  const slugError = validateSaveSlug(channel as SaveChannel, slug);
  if (slugError) {
    return NextResponse.json({ error: slugError }, { status: 400 });
  }
  const label = typeof payload.label === 'string' ? payload.label.trim() : '';
  if (!label) {
    return NextResponse.json({ error: 'Display label is required.' }, { status: 400 });
  }
  const profile = payload.profile as Partial<ProfileDefinition> | undefined;
  if (!profile || typeof profile !== 'object' || !profile.controls || !Array.isArray(profile.curves)) {
    return NextResponse.json({ error: 'Invalid profile definition.' }, { status: 400 });
  }

  const cwd = process.cwd();
  const channelMeta = SAVE_CHANNEL_META[channel as SaveChannel];
  const channelRoot = path.resolve(/*turbopackIgnore: true*/ cwd, channelMeta.dir);
  const targetDir = path.resolve(/*turbopackIgnore: true*/ channelRoot, slug);
  if (!targetDir.startsWith(channelRoot + path.sep)) {
    return NextResponse.json({ error: 'Invalid target folder path.' }, { status: 400 });
  }

  const targetJsonPath = path.join(targetDir, 'fancontrol-b4-matx.json');
  const targetSidecarPath = path.join(targetDir, 'fancontrol-b4-matx.hardware.json');
  const overwrite = Boolean(payload.overwrite);
  if (fs.existsSync(/*turbopackIgnore: true*/ targetJsonPath) && !overwrite) {
    return NextResponse.json(
      { error: 'Profile folder already exists. Enable overwrite to replace it.', exists: true },
      { status: 409 },
    );
  }

  const sourceProfileId = typeof payload.sourceProfileId === 'string' ? payload.sourceProfileId : profile.baseProfileId;
  const sourceRelPath = typeof payload.sourceRelPath === 'string' ? payload.sourceRelPath : undefined;
  let templatePath: string;
  try {
    templatePath = resolveSourceTemplatePath(cwd, sourceRelPath, sourceProfileId);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Base template missing.' }, { status: 500 });
  }

  const templateDoc = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ templatePath, 'utf8')) as Record<string, unknown>;
  const fullProfile = profile as ProfileDefinition;
  const patchedDoc = applyProfileEditsToNativeConfig(templateDoc, fullProfile);
  const sidecar = buildHardwareSidecar(fullProfile, {
    label,
    category: channelMeta.category,
    baseProfileId: sourceProfileId,
  });

  const relPath = `${channelMeta.dir}/${slug}/fancontrol-b4-matx.json`;
  const id = CANONICAL_PROFILES[relPath]?.id ?? `custom:${relPath}`;

  let validatedProfile: ProfileDefinition;
  try {
    const fanHardware = sidecar.fans !== undefined ? readFanHardware(sidecar.fans) : undefined;
    validatedProfile = loadProfile(id, label, (patchedDoc as { FanControl: NativeFanControlConfig }).FanControl, {
      baseProfileId: typeof sidecar.baseProfileId === 'string' ? sidecar.baseProfileId : undefined,
      ...(fanHardware ? { fanHardware } : {}),
      ...(fullProfile.caseLayout ? { caseLayout: fullProfile.caseLayout } : {}),
      ...(fullProfile.radiatorDirection ? { radiatorDirection: fullProfile.radiatorDirection } : {}),
      ...(fullProfile.topDirection ? { topDirection: fullProfile.topDirection } : {}),
      ...(fullProfile.bottomMod ? { bottomMod: fullProfile.bottomMod } : {}),
      ...(fullProfile.bottomSpacers ? { bottomSpacers: fullProfile.bottomSpacers } : {}),
      category: channelMeta.category,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Profile validation failed.' },
      { status: 400 },
    );
  }

  fs.mkdirSync(/*turbopackIgnore: true*/ targetDir, { recursive: true });
  fs.writeFileSync(/*turbopackIgnore: true*/ targetJsonPath, JSON.stringify(patchedDoc, null, 2), 'utf8');
  fs.writeFileSync(/*turbopackIgnore: true*/ targetSidecarPath, JSON.stringify(sidecar, null, 2), 'utf8');

  if (payload.inheritEnvironment !== false) {
    const sourceEnvPath = path.join(path.dirname(templatePath), 'environment.mjs');
    const targetEnvPath = path.join(targetDir, 'environment.mjs');
    if (fs.existsSync(/*turbopackIgnore: true*/ sourceEnvPath) && (!fs.existsSync(/*turbopackIgnore: true*/ targetEnvPath) || overwrite)) {
      fs.copyFileSync(/*turbopackIgnore: true*/ sourceEnvPath, /*turbopackIgnore: true*/ targetEnvPath);
    }
  }

  return NextResponse.json(
    {
      ok: true,
      id,
      relPath,
      profile: validatedProfile,
      profileSource: {
        id,
        label,
        relPath,
        curveCount: validatedProfile.curves.length,
      },
    },
    { status: 201 },
  );
}
