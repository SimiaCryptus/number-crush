import { defineConfig } from 'vite';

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

export default defineConfig({
  base: './',
  plugins: [stripStandaloneCatalogTags()],
});
