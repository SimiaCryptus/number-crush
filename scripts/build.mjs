import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const STANDALONE = process.env.STANDALONE === '1';

const RUNTIME_DIRS = ['src', 'css', 'styles', 'audio', 'vendor', 'presets', 'assets'];
const EXCLUDED_FILES = new Set([
  'eslint.config.js',
  'eslint.config.mjs',
  'vite.config.js',
  'vite.config.ts',
  'playwright.config.js',
  'theme.themecad.js',
  'catalog-display.js',
]);
const RUNTIME_EXTS = new Set([
  '.html',
  '.css',
  '.js',
  '.mjs',
  '.svg',
  '.png',
  '.ico',
  '.webmanifest',
  '.json',
]);

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });

  for (const dir of RUNTIME_DIRS) {
    const srcDir = path.join(ROOT, dir);
    if (await exists(srcDir)) {
      await fs.cp(srcDir, path.join(DIST, dir), { recursive: true });
    }
  }

  const entries = await fs.readdir(ROOT, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const name = entry.name;
    if (name.startsWith('.')) continue;
    if (EXCLUDED_FILES.has(name)) continue;
    if (name === 'package.json' || name === 'package-lock.json' || name === 'entry.json') continue;
    const ext = path.extname(name).toLowerCase();
    if (!RUNTIME_EXTS.has(ext)) continue;
    await fs.copyFile(path.join(ROOT, name), path.join(DIST, name));
  }

  const indexPath = path.join(DIST, 'index.html');
  if (STANDALONE && (await exists(indexPath))) {
    let html = await fs.readFile(indexPath, 'utf8');
    html = html.replace(
      /[ \t]*<!--\s*cognotik:game-bar:start[\s\S]*?cognotik:game-bar:end\s*-->\r?\n?/gi,
      ''
    );
    html = html.replace(
      /[ \t]*<script\b[^>]*\bsrc=["']\/js\/multiplayer\.js["'][^>]*>\s*<\/script>\r?\n?/gi,
      ''
    );
    await fs.writeFile(indexPath, html, 'utf8');
  }

  await fs.writeFile(path.join(DIST, '.nojekyll'), '', 'utf8');
  console.log(`Built ${STANDALONE ? 'standalone ' : ''}bundle in dist/`);
}

main();
