import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

function stripStandaloneCatalogTags() {
  return {
    name: 'strip-standalone-catalog-tags',
    transformIndexHtml(html) {
      if (process.env.STANDALONE !== '1') return html;
      return html
        .replace(
          /[ \t]*<!--\s*cognotik:game-bar:start[\s\S]*?cognotik:game-bar:end\s*-->\r?\n?/gi,
          ''
        )
        .replace(
          /[ \t]*<script\b[^>]*\bsrc=["']\/js\/multiplayer\.js["'][^>]*>\s*<\/script>\r?\n?/gi,
          ''
        );
    },
  };
}

function copyStaticRuntimeAssets() {
  return {
    name: 'copy-static-runtime-assets',
    async closeBundle() {
      const distDir = path.join(ROOT, 'dist');
      for (const rel of ['theme-boot.js', 'audio']) {
        const src = path.join(ROOT, rel);
        try {
          await fs.access(src);
          await fs.cp(src, path.join(distDir, rel), { recursive: true });
        } catch {
          // ignore if absent
        }
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [stripStandaloneCatalogTags(), copyStaticRuntimeAssets()],
});
