import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ImportedCursorEntry, ImportedCursorManifest } from '../shared/src/presets.js';

export interface XcurConfLine {
  size: number;
  xhot: number;
  yhot: number;
  filename: string;
  delayMs: number;
}

export function parseXcurConf(content: string): XcurConfLine[] {
  const lines: XcurConfLine[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 4) continue;
    const size = Number(parts[0]);
    const xhot = Number(parts[1]);
    const yhot = Number(parts[2]);
    const filename = parts[3];
    const delayMs = parts[4] ? Number(parts[4]) : 50;
    if (
      !Number.isFinite(size) ||
      !Number.isFinite(xhot) ||
      !Number.isFinite(yhot) ||
      size <= 0
    ) {
      continue;
    }
    lines.push({
      size,
      xhot,
      yhot,
      filename,
      delayMs: Number.isFinite(delayMs) && delayMs > 0 ? Math.round(delayMs) : 50,
    });
  }
  return lines;
}

export function selectBestSize(
  entries: XcurConfLine[],
  preferredSize: number,
): XcurConfLine[] {
  const bySize = new Map<number, XcurConfLine[]>();
  for (const entry of entries) {
    const list = bySize.get(entry.size) ?? [];
    list.push(entry);
    bySize.set(entry.size, list);
  }
  const sizes = [...bySize.keys()].sort((a, b) => a - b);
  if (sizes.length === 0) return [];

  // Prefer the exact size, or the smallest size >= preferredSize, or the largest available.
  const chosen =
    sizes.find((s) => s === preferredSize) ??
    sizes.find((s) => s > preferredSize) ??
    sizes[sizes.length - 1];

  return bySize.get(chosen) ?? [];
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'cursor';
}

function main(): void {
  const args = process.argv.slice(2);
  let preferredSize = 48;
  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--size' && args[i + 1]) {
      preferredSize = Number(args[i + 1]) || 48;
      i++;
    } else {
      positional.push(args[i]);
    }
  }

  const [inputPath, displayName] = positional;
  if (!inputPath || !displayName) {
    console.error(
      'Usage: npm run import-xcursor -- <path-to-xcursor> "<Display Name>" [--size 48]',
    );
    process.exit(1);
  }

  const resolvedInput = path.resolve(inputPath);
  if (!fs.existsSync(resolvedInput)) {
    console.error(`Cursor file not found: ${resolvedInput}`);
    process.exit(1);
  }

  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const importedRoot = path.join(repoRoot, 'client', 'public', 'cursors', 'imported');
  const manifestPath = path.join(importedRoot, 'manifest.json');
  const slug = slugify(displayName);
  const targetDir = path.join(importedRoot, slug);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tcd-xcur-'));

  try {
    const confPath = path.join(tmpDir, `${slug}.conf`);
    execFileSync('xcur2png', ['-c', confPath, '-d', tmpDir, resolvedInput], {
      stdio: 'inherit',
    });

    const confContent = fs.readFileSync(confPath, 'utf8');
    const parsed = parseXcurConf(confContent);
    const chosen = selectBestSize(parsed, preferredSize);

    if (chosen.length === 0) {
      throw new Error('No cursor frames found in xcur2png output.');
    }

    fs.mkdirSync(targetDir, { recursive: true });
    // Clear older frames in case re-importing the same name
    for (const old of fs.readdirSync(targetDir)) {
      if (old.endsWith('.png')) {
        fs.unlinkSync(path.join(targetDir, old));
      }
    }

    const frames = chosen.map((line, index) => {
      const srcPng = path.isAbsolute(line.filename)
        ? line.filename
        : path.join(tmpDir, path.basename(line.filename));
      const outName = `frame-${String(index).padStart(3, '0')}.png`;
      fs.copyFileSync(srcPng, path.join(targetDir, outName));
      return {
        url: `/cursors/imported/${slug}/${outName}`,
        delayMs: line.delayMs,
      };
    });

    const primary = chosen[0];
    const entry: ImportedCursorEntry = {
      id: `xcur-${slug}`,
      label: displayName.trim(),
      size: primary.size,
      hotspot: [
        Number((primary.xhot / primary.size).toFixed(4)),
        Number((primary.yhot / primary.size).toFixed(4)),
      ],
      frames,
    };

    let manifest: ImportedCursorManifest = { cursors: [] };
    if (fs.existsSync(manifestPath)) {
      manifest = JSON.parse(
        fs.readFileSync(manifestPath, 'utf8'),
      ) as ImportedCursorManifest;
    }
    manifest.cursors = [
      ...manifest.cursors.filter((c) => c.id !== entry.id),
      entry,
    ];

    fs.mkdirSync(importedRoot, { recursive: true });
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

    console.log(
      `Imported "${entry.label}" (${frames.length} frame${frames.length === 1 ? '' : 's'}, ${entry.size}px) -> ${targetDir}`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main();
}
