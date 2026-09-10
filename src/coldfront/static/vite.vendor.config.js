import { defineConfig } from 'vite';
import path from 'path';

// Builds the shared runtime that both the host Inertia bundle and prebuilt plugin bundles import
// through the page's import map.
//
// All entries are built together on purpose: Rollup hoists React into a single shared chunk that
// every entry imports, which is what guarantees exactly one React instance at runtime. Two copies
// of React silently break hooks, so this must not be split into separate builds.
//
// Runs BEFORE the app build (it owns emptyOutDir); see the "build" script in package.json.
export default defineConfig({
  root: path.resolve(__dirname, 'src'),
  base: '',
  resolve: {
    // vendor.ui bundles @coldfront/ui, which now pulls in shadcn components. Those import through
    // "@/", so this build needs the same alias the app build and tsconfig use.
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: path.resolve(__dirname, 'bundles'),
    emptyOutDir: true,
    assetsDir: '',
    manifest: 'manifest.vendor.json',
    rollupOptions: {
      preserveEntrySignatures: 'exports-only',
      input: {
        'vendor.react': path.resolve(__dirname, 'src/inertia/vendor/react.js'),
        'vendor.react-dom': path.resolve(
          __dirname,
          'src/inertia/vendor/react-dom.js'
        ),
        'vendor.react-dom-client': path.resolve(
          __dirname,
          'src/inertia/vendor/react-dom-client.js'
        ),
        'vendor.jsx-runtime': path.resolve(
          __dirname,
          'src/inertia/vendor/jsx-runtime.js'
        ),
        'vendor.inertia': path.resolve(
          __dirname,
          'src/inertia/vendor/inertia.js'
        ),
        'vendor.ui': path.resolve(__dirname, 'src/inertia/ui/index.ts'),
      },
      output: {
        format: 'es',
        entryFileNames: '[name].js',
        chunkFileNames: 'vendor.chunk.[name].js',
        assetFileNames: '[name].[ext]',
      },
    },
  },
});
