// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * Every shim under `src/shared/` is an entry point, and Django maps its emitted file to a bare
 * specifier in the page's import map. Keep this in step with `SHARED_MODULES` in
 * `src/coldfront/spa/manifest.py`; the build fails the manifest check otherwise.
 */
const sharedEntries = {
  'shared/react': here('src/shared/react.ts'),
  'shared/react-dom': here('src/shared/react-dom.ts'),
  'shared/react-dom-client': here('src/shared/react-dom-client.ts'),
  'shared/react-jsx-runtime': here('src/shared/react-jsx-runtime.ts'),
  'shared/react-jsx-dev-runtime': here('src/shared/react-jsx-dev-runtime.ts'),
  'shared/router': here('src/shared/router.ts'),
  'shared/query': here('src/shared/query.ts'),
  'shared/table': here('src/shared/table.ts'),
  'shared/form': here('src/shared/form.ts'),
  'shared/ui': here('src/shared/ui.ts'),
  'shared/sdk': here('src/shared/sdk.ts'),
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],

  // Django serves the shell and rewrites asset URLs through the manifest, so the built files
  // must reference each other by a path that is correct under STATIC_URL -- including when
  // BASE_PATH puts the deployment on a sub-path. Vite writes relative URLs with base: './'.
  base: './',

  build: {
    outDir: here('../../src/coldfront/spa/static/spa'),
    emptyOutDir: true,
    manifest: 'manifest.json',
    sourcemap: mode !== 'production',
    target: 'es2022',
    rollupOptions: {
      input: {
        main: here('src/main.tsx'),
        ...sharedEntries,
      },
      // Entry chunks must keep their exports: the shims exist only to re-export, and the
      // default ("strict" for a single entry) would let Rollup drop them.
      preserveEntrySignatures: 'exports-only',
    },
  },

  server: {
    port: Number(process.env.SPA_DEV_PORT ?? 5273),
    strictPort: true,
  },
}));
