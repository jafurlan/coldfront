// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The Vite configuration a ColdFront plugin builds with.
 *
 * ```ts
 * import { coldfrontPlugin } from '@coldfront/vite-preset';
 *
 * export default coldfrontPlugin({
 *   id: 'myplugin',
 *   outDir: '../myplugin/static/myplugin/ui',
 * });
 * ```
 *
 * A preset rather than a template to copy, because `SHARED_SPECIFIERS` below is the SDK's ABI.
 * Every entry has to be external: the host serves those modules through the page's import map, and
 * a plugin that bundles its own copy of one gets a second React -- "Invalid hook call", from
 * inside React's internals, with nothing pointing at the plugin. If each plugin carried its own
 * copy of this list, adding a shared module in a later SDK release would silently double-bundle it
 * everywhere until every plugin was updated by hand. Bumping this package is the update.
 */

import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type UserConfig } from 'vite';

/**
 * What the host shares, and therefore what a plugin must not bundle.
 *
 * Kept in step with `SHARED_MODULES` in `src/coldfront/spa/manifest.py` and with the shims in
 * `frontend/app/src/shared/`; a test asserts all three agree. Adding one is a minor SDK version,
 * removing one is a major.
 */
export const SHARED_SPECIFIERS = [
  'react',
  'react-dom',
  'react-dom/client',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
  '@tanstack/react-router',
  '@tanstack/react-query',
  '@tanstack/react-table',
  '@tanstack/react-form',
  '@coldfront/ui',
  '@coldfront/plugin-sdk',
] as const;

export interface ColdFrontPluginOptions {
  /**
   * The plugin's id, matching its Python `PluginConfig` label and its `manifest.id`.
   *
   * Checked against `outDir`, because the commonest way to break a new plugin is to copy an
   * existing one's config and leave its output path pointing at the plugin it was copied from --
   * which builds cleanly and silently replaces the other plugin's bundle.
   */
  id: string;
  /** Where the built bundle goes: the plugin package's `static/<id>/ui` directory. */
  outDir: string;
  /** The entry module. Defaults to `src/index.tsx`. */
  entry?: string;
  /** Emit a stylesheet for the plugin's own Tailwind classes. Off unless the plugin has any. */
  css?: boolean;
}

/**
 * Build one ESM file, plus a stylesheet when asked for.
 *
 * A single file is not a preference. Django's `ManifestStaticFilesStorage` does not rewrite the
 * specifiers in a JS module -- `support_js_module_import_aggregation` is off by default, and even
 * enabled it only matches literal `./`-prefixed strings, while Vite's chunk loader builds its URLs
 * computationally. So a code-split plugin would ask for chunk names that hashed storage has
 * renamed. Bare specifiers are exempt from that rewriting, which is why the externals above are
 * always safe.
 */
export function coldfrontPlugin(options: ColdFrontPluginOptions): UserConfig {
  const { id, outDir, entry = 'src/index.tsx', css = false } = options;

  if (!outDir.includes('static')) {
    throw new Error(
      `outDir must be inside the plugin package's static/ directory, so that ` +
        `AppDirectoriesFinder collects it; got "${outDir}".`,
    );
  }

  return defineConfig({
    plugins: css ? [react(), tailwindcss()] : [react()],

    build: {
      outDir,
      emptyOutDir: true,
      target: 'es2022',
      cssCodeSplit: false,
      lib: {
        entry,
        name: id,
        formats: ['es'],
        // Named for the plugin, not hashed: `PluginUIEntry(module=...)` names this file in Python,
        // and `staticfiles_storage.url()` is what adds a hash when the deployment wants one.
        fileName: () => 'index.js',
        cssFileName: 'index',
      },
      rollupOptions: {
        external: [...SHARED_SPECIFIERS],
        output: {
          // One file, for the reason in the docstring above.
          inlineDynamicImports: true,
        },
      },
    },

    // The shared modules do not exist on disk during `vite dev` either; leaving them to the
    // optimizer would have it rewrite them into pre-bundled copies, which is the same duplicate
    // React by another route.
    optimizeDeps: {
      exclude: [...SHARED_SPECIFIERS],
    },
  });
}
