// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Loading plugin UI bundles, without letting any of them break the app.
 *
 * Five layers, all of them load-bearing:
 *
 * 1. `Promise.allSettled` -- one rejection never blocks the others or boot.
 * 2. Timeouts on both the import and the register call, configured by the server.
 * 3. A staging registry committed atomically, so a plugin that throws mid-register contributes
 *    nothing rather than a fragment.
 * 4. Session quarantine, so a plugin that crashes on load does not make the app unrecoverable
 *    by refresh.
 * 5. Error boundaries at every injection point (see slots.tsx and object-tabs.tsx).
 *
 * This mirrors the server's own philosophy: `_dispatch_target_callbacks` already wraps every
 * plugin callback and notifies admins rather than failing the core operation.
 */

import { assertReactIdentity, sdkSatisfies } from '@coldfront/plugin-sdk';
import type { PluginManifest, PluginRegister } from '@coldfront/plugin-sdk';

import { getBootstrap, type BootstrapPlugin } from '../lib/bootstrap.js';
import { makeHost, type HostServices } from './host.js';
import { isQuarantined, quarantine } from './quarantine.js';
import { createStagingRegistry, type StagingRegistry } from './registry.js';

export type DiagnosticLevel = 'error' | 'skipped';

export interface PluginDiagnostic {
  id: string;
  level: DiagnosticLevel;
  message: string;
}

/** Tuned for a LAN. A deployment behind a slow reverse proxy overrides both from settings. */
const DEFAULT_TIMEOUTS = { import: 8000, register: 3000 };

const diagnostics: PluginDiagnostic[] = [];

/** Everything that went wrong or was skipped during boot, for a debug panel and for tests. */
export function getPluginDiagnostics(): PluginDiagnostic[] {
  return [...diagnostics];
}

export function resetPluginDiagnostics(): void {
  diagnostics.length = 0;
}

function diag(id: string, level: DiagnosticLevel, message: string) {
  diagnostics.push({ id, level, message });
  const log = level === 'error' ? console.error : console.warn;
  log(`[coldfront] plugin "${id}" ${level}: ${message}`);
}

function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} did not finish within ${ms}ms.`)), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

interface PluginModule {
  manifest?: PluginManifest;
  default?: PluginRegister;
}

/**
 * Resolve a plugin's module path against the page, not against whatever served this script.
 *
 * The server hands out a root-relative static path -- `/static/myplugin/ui/index.js`, already
 * carrying BASE_PATH -- and a relative specifier in `import()` resolves against the *importing
 * module's* URL. In a production build that is the same origin as the page and the two agree. Run
 * against the Vite dev server they do not: this module is served from localhost:5173, so every
 * plugin bundle was fetched from the dev server, which has never heard of `/static/`, and every
 * plugin in development failed to import and was quarantined for the session.
 */
function moduleUrl(module: string): string {
  return new URL(module, window.location.origin).href;
}

/**
 * The services a plugin can reach once the app is running.
 *
 * Populated after `createRouter`, which is after every plugin has registered -- so this object is
 * handed out empty and filled in later. See host.ts.
 */
export const hostServices: Partial<HostServices> = {};

/**
 * Import a plugin and run its `register`, leaving the result staged but not committed.
 *
 * Returns the staging area on success, or null if the plugin was skipped or failed. Importing and
 * registering happen concurrently across plugins; committing does not (see `loadPlugins`).
 */
async function prepareOne(
  plugin: BootstrapPlugin,
  timeouts: { import: number; register: number },
): Promise<StagingRegistry | null> {
  // Layer 1a: the server already decided this bundle is unusable. No import(), no bytes.
  if (!plugin.compatible) {
    diag(plugin.id, 'skipped', plugin.reason ?? 'Not compatible with this ColdFront.');
    return null;
  }

  // Layer 4: it broke earlier in this session, and the bundle has not changed since.
  const url = moduleUrl(plugin.module);
  if (isQuarantined(plugin.id, url)) {
    diag(
      plugin.id,
      'skipped',
      'Quarantined after failing to load earlier in this session. Use Retry once it is fixed.',
    );
    return null;
  }

  try {
    // Layer 2: the bundle may not arrive. `@vite-ignore` keeps the bundler from trying to
    // resolve a URL that only exists at runtime. What comes back is asserted, then immediately
    // checked below.
    const imported: unknown = await withTimeout(
      import(/* @vite-ignore */ url) as Promise<unknown>,
      timeouts.import,
      'Loading the plugin bundle',
    );
    const module = imported as PluginModule;

    if (typeof module.default !== 'function') {
      throw new Error('The entry module has no default export, so there is nothing to register.');
    }

    // The third compatibility check. The server checked the declared range; this checks what the
    // bundle actually says, which differs when a stale .js survives a partial collectstatic.
    const manifest = module.manifest;
    if (manifest !== undefined && !sdkSatisfies(manifest.sdk)) {
      throw new Error(
        `The loaded bundle declares SDK ${manifest.sdk}, which this ColdFront does not implement. ` +
          `The served file is probably stale -- re-run collectstatic.`,
      );
    }

    // Turns "Invalid hook call" from React's internals into a named error against a named plugin.
    assertReactIdentity(plugin.id);

    // Layer 3: nothing is visible to the app until the commit in loadPlugins.
    const staging = createStagingRegistry(plugin.id, plugin.base_url);
    await withTimeout(
      Promise.resolve(module.default(makeHost(plugin, staging, hostServices))),
      timeouts.register,
      'Registering the plugin',
    );
    return staging;
  } catch (error) {
    quarantine(plugin.id, url);
    diag(plugin.id, 'error', error instanceof Error ? error.message : String(error));
    return null;
  }
}

/**
 * Load every compatible plugin bundle. Resolves once they have all settled, one way or another.
 *
 * Boot blocks on this, which is affordable because the shell emits a `modulepreload` for each
 * bundle: they download in parallel with the app's own chunks and are already in the module map
 * by the time this runs.
 *
 * Downloading and registering run concurrently; committing runs afterwards, strictly in PLUGINS
 * order. That split is what makes conflicts deterministic -- committing as each plugin finished
 * would order them by download time, so which of two plugins won a contested slot could change
 * between reloads on the same machine.
 */
export async function loadPlugins(): Promise<PluginDiagnostic[]> {
  const bootstrap = getBootstrap();
  const timeouts = {
    import: bootstrap.pluginTimeouts?.import ?? DEFAULT_TIMEOUTS.import,
    register: bootstrap.pluginTimeouts?.register ?? DEFAULT_TIMEOUTS.register,
  };

  // Layer 1: allSettled, so one rejection never blocks the others. prepareOne swallows its own
  // failures, so this is belt and braces against a bug in the loader itself.
  const prepared = await Promise.allSettled(
    bootstrap.plugins.map((plugin) => prepareOne(plugin, timeouts)),
  );

  for (const [index, result] of prepared.entries()) {
    if (result.status === 'rejected') {
      const plugin = bootstrap.plugins[index];
      if (plugin !== undefined) {
        diag(plugin.id, 'error', String(result.reason));
      }
      continue;
    }
    try {
      result.value?.commit();
    } catch (error) {
      const plugin = bootstrap.plugins[index];
      diag(
        plugin?.id ?? 'unknown',
        'error',
        `Failed to commit registrations: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return getPluginDiagnostics();
}
