import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

// Builds this plugin's frontend as a single ES module, entirely independently of ColdFront's
// bundle.
//
// The `external` list is the whole trick: React, the Inertia adapter and ColdFront's UI kit are
// NOT bundled here. They stay as bare `import` specifiers in the output, and the browser resolves
// them through the import map ColdFront emits on every Inertia page. So this plugin shares the
// host's single React instance -- no duplicate React, no broken hooks -- and rebuilding it never
// requires rebuilding ColdFront.
// The stylesheet is the CSS half of the same idea. Tailwind only emits the utilities it can see,
// and ColdFront's build never scans this directory, so any raw utility class written here has to
// be compiled here. src/styles.css imports the host's design tokens so the two stay in step.
// The output is declared to Django as `inertia_styles` and linked from the page's <head>.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: path.resolve(__dirname, '../static/demo_react_plugin'),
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
