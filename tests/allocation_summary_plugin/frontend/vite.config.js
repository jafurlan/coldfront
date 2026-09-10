import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

// Builds this plugin's frontend as a single ES module, entirely independently of ColdFront's
// bundle. Identical in shape to tests/demo_react_plugin/frontend/vite.config.js, because the
// contract is the same for every plugin: React, the Inertia adapter and ColdFront's UI kit are
// `external`, so they stay bare `import` specifiers that the page's import map resolves to the
// host's already-loaded copies. One React instance, and no host rebuild when this changes.
//
// The stylesheet is the CSS half of the same idea. Tailwind emits only the utilities it can see,
// and ColdFront's build never scans this directory, so utility classes written here are compiled
// here. src/styles.css imports the host's design tokens so the two stay in step.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: path.resolve(__dirname, '../static/allocation_summary_plugin'),
    emptyOutDir: false,
    cssCodeSplit: false,
    lib: {
      entry: path.resolve(__dirname, 'src/index.tsx'),
      formats: ['es'],
      fileName: () => 'plugin.js',
      cssFileName: 'plugin',
    },
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        '@inertiajs/react',
        '@coldfront/ui',
      ],
    },
  },
});
