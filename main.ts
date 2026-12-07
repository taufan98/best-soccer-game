// Coral Bay Cup — the hand-in program (Node 22, standard library only).
//
// It takes this repository's game/ and screenshots/ and lays them out in
// /output (or MAKEFUN_OUTPUT_DIR outside the grader), then writes
// /output/dossier.json with the vendored make.fun library, so the sealed
// scorer can check the entry and the judge can read it.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program runs twice in the grader and both runs must write the same
// bytes: it copies files in a fixed order and the dossier is deterministic,
// so that holds as long as game/ and screenshots/ do not change between runs.
// When the dossier is refused, every refusal is printed and the process
// exits 1 instead of leaving a half-written output behind.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps for this bounty: the dossier text cap, at most four
// screenshots of 256 KiB each, and the game/ tree limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntry() {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  }
}

/**
 * Walk a directory tree and return every entry (files and directories) with
 * its path relative to the tree root and its size in bytes.
 */
function walkTree(root: string): { rel: string; bytes: number; isDir: boolean; isFile: boolean }[] {
  const found: { rel: string; bytes: number; isDir: boolean; isFile: boolean }[] = [];
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const dir = rel === '' ? root : join(root, rel);
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      throw new Error(`${rel === '' ? root : rel} cannot be read`);
    }
    for (const entry of entries) {
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const st = statSync(join(root, childRel));
      found.push({ rel: childRel, bytes: st.size, isDir: st.isDirectory(), isFile: st.isFile() });
      if (st.isDirectory()) stack.push(childRel);
    }
  }
  return found;
}

/**
 * Every reason buildDossier would refuse this entry, one line each.
 * buildDossier itself stops at the first refusal, so this re-checks the same
 * caps independently and lists them all: tree size and shape, the index page,
 * and every screenshot's name, size and file type.
 */
function listRefusals(dir: string): string[] {
  const problems: string[] = [];
  const fmt = (n: number) => n.toLocaleString('en-US');

  const gameRoot = join(dir, 'game');
  let gameEntries: ReturnType<typeof walkTree> = [];
  try {
    gameEntries = walkTree(gameRoot);
  } catch {
    problems.push('dossier: game/ is missing or cannot be read (it holds the static game, index.html at its root)');
  }
  if (gameEntries.length > 0) {
    if (gameEntries.length > caps.game_max_files!) {
      problems.push(`dossier cap: game/ has ${fmt(gameEntries.length)} files and directories (max ${fmt(caps.game_max_files!)})`);
    }
    const totalBytes = gameEntries.filter((e) => e.isFile).reduce((sum, e) => sum + e.bytes, 0);
    if (totalBytes > caps.game_max_bytes!) {
      problems.push(`dossier cap: game/'s files come to ${fmt(totalBytes)} bytes (max ${fmt(caps.game_max_bytes!)})`);
    }
    const longPaths = gameEntries.filter((e) => Buffer.byteLength(e.rel) > caps.game_path_max_bytes!);
    for (const entry of longPaths.slice(0, 5)) {
      problems.push(`dossier cap: game/${entry.rel} is a path of ${fmt(Buffer.byteLength(entry.rel))} bytes (max ${fmt(caps.game_path_max_bytes!)})`);
    }
    if (longPaths.length > 5) problems.push(`dossier cap: ... and ${fmt(longPaths.length - 5)} more paths under game/ over ${fmt(caps.game_path_max_bytes!)} bytes`);
    for (const entry of gameEntries) {
      if (!entry.isDir && !entry.isFile) problems.push(`dossier: game/${entry.rel} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
    const index = gameEntries.find((e) => e.rel === 'index.html');
    if (!index) problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (!index.isFile) problems.push('dossier: game/index.html is a directory, not the page');
    else if (index.bytes > 1048576) problems.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max 1,048,576)`);
  }

  const shotsRoot = join(dir, 'screenshots');
  let shotNames: string[] = [];
  try {
    shotNames = readdirSync(shotsRoot, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    problems.push('dossier: screenshots/ is missing or cannot be read (it holds the game screenshots, the first by name the cover)');
  }
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (shotNames.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shotNames.length > maxShots) problems.push(`dossier cap: screenshots/ has ${fmt(shotNames.length)} files (max ${fmt(maxShots)}): ${shotNames.join(', ')}`);
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shotNames) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const path = join(shotsRoot, name);
    const size = statSync(path).size;
    if (size > maxShotBytes) problems.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
    const head = readFileSync(path).subarray(0, 8);
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
  }
  return problems;
}

copyEntry();

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  let lines: string[] = [];
  try {
    lines = listRefusals(outDir);
  } catch {
    // A file that went away mid-check: the library's own words still apply.
  }
  if (lines.length === 0) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
  } else {
    console.error(
      [
        `main.ts: no dossier.json written: buildDossier refuses this entry (${lines.length === 1 ? '1 reason' : `${lines.length} reasons`}):`,
        ...lines.map((line) => `  ${line}`),
        `(buildDossier stopped at the first it met: ${err.message})`,
      ].join('\n'),
    );
  }
  process.exitCode = 1;
}
