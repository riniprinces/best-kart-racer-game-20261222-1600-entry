// Comet Kart hand-in program, second version (Node 22, standard library only).
//
// What changed from the first version: before copying anything, the program
// now preflights the entry against the gate's public limits (screenshot count
// and size, a real game/index.html, no symbolic links anywhere in game/), so a
// broken entry fails here with a plain reason instead of at the grader. After
// writing the dossier it prints a short manifest with byte counts and the
// dossier's SHA-256, which makes the two grader runs easy to compare.
//
// The game itself is game/ (static files, no network), the maker's renders are
// screenshots/, and dossier.json is written by the vendored make.fun library.
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from 'node:crypto';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps, mirrored so the dossier is built under the same limits the
// scorer applies: four screenshots of 256 KiB, 993 game entries, 48 MiB of
// game files, 1000 byte paths and a 160 KiB dossier text budget.
const gateCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

interface TreeStats {
  files: number;
  bytes: number;
  problems: string[];
}

function inspectTree(rootName: string): TreeStats {
  const stats: TreeStats = { files: 0, bytes: 0, problems: [] };
  const root = join(repoRoot, rootName);
  if (!existsSync(root)) {
    stats.problems.push(`${rootName}/ is missing beside main.ts`);
    return stats;
  }
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      const shown = relative(repoRoot, full);
      if (lstatSync(full).isSymbolicLink()) {
        stats.problems.push(`${shown} is a symbolic link; plain files only`);
      } else if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        stats.files += 1;
        stats.bytes += statSync(full).size;
      } else {
        stats.problems.push(`${shown} is not a regular file`);
      }
    }
  };
  walk(root);
  return stats;
}

function preflight(): { game: TreeStats; shots: TreeStats } {
  const game = inspectTree('game');
  const shots = inspectTree('screenshots');
  if (!existsSync(join(repoRoot, 'game', 'index.html'))) {
    game.problems.push('game/index.html is missing; the browser opens that page');
  }
  const shotNames = existsSync(join(repoRoot, 'screenshots'))
    ? readdirSync(join(repoRoot, 'screenshots')).filter((name) => !name.startsWith('.'))
    : [];
  if (shotNames.length < 3 || shotNames.length > 4) {
    shots.problems.push(`screenshots/ holds ${shotNames.length} images; the gate wants 3 or 4`);
  }
  for (const name of shotNames) {
    const bytes = statSync(join(repoRoot, 'screenshots', name)).size;
    if (bytes > 262144) shots.problems.push(`screenshots/${name} is ${bytes} bytes; the cap is 262144`);
    if (!/\.(png|jpe?g)$/i.test(name)) shots.problems.push(`screenshots/${name} is not a PNG or JPEG name`);
  }
  const problems = [...game.problems, ...shots.problems];
  if (problems.length > 0) {
    throw new Error(`entry preflight failed:\n  - ${problems.join('\n  - ')}`);
  }
  return { game, shots };
}

function copyIntoOutput(rootName: string): void {
  cpSync(join(repoRoot, rootName), join(outputDir, rootName), { recursive: true });
}

function handInGame(): void {
  const { game, shots } = preflight();
  mkdirSync(outputDir, { recursive: true });
  copyIntoOutput('game');
  copyIntoOutput('screenshots');
  const dossier = buildDossier(outputDir, gateCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  const digest = createHash('sha256').update(dossier).digest('hex');
  console.log('Comet Kart: Neon Harbor GP, handed in.');
  console.log(`  game/         ${game.files} files, ${game.bytes} bytes`);
  console.log(`  screenshots/  ${shots.files} files, ${shots.bytes} bytes`);
  console.log(`  dossier.json  ${dossier.byteLength} bytes, sha256 ${digest}`);
}

try {
  handInGame();
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`dossier refused by the make.fun library: ${error.message}`);
    process.exitCode = 1;
  } else if (error instanceof Error) {
    console.error(error.message);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
