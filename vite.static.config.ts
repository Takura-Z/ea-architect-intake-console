import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import tsconfigPaths from 'vite-tsconfig-paths';

// Separate static export: no SSR, server entry, inline script, or backend.
const staticDocument = (): Plugin => ({
  name: 'ea-architect-static-document',
  generateBundle(_, bundle) {
    const entry = Object.values(bundle).find(item => item.type === 'chunk' && item.isEntry);
    if (!entry) throw new Error('Static entry is missing.');
    const styles = Object.values(bundle).filter(item => item.type === 'asset' && item.fileName.endsWith('.css'));
    this.emitFile({ type: 'asset', fileName: 'index.html', source: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>EA ARCHITECT | Strategy to Bot — Custom MT5 Expert Advisors</title>
<meta name="description" content="Turn your trading strategy into a working MetaTrader 5 Expert Advisor. Submit your rules for a personal review and development quote.">
<meta property="og:title" content="EA ARCHITECT | Strategy to Bot"><meta property="og:description" content="Your trading rules. Precision-built automation. Submit your strategy for a custom MT5 Expert Advisor."><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">${styles.map(item => `<link rel="stylesheet" href="/${item.fileName}">`).join('')}
<script type="module" src="/${entry.fileName}"></script></head><body><div id="root"></div></body></html>` });
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), tsconfigPaths(), staticDocument()],
  build: { outDir: 'dist-pages', sourcemap: false, rollupOptions: { input: 'src/static.tsx' } },
});