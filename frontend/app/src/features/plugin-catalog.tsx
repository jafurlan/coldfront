// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Shared reading of a plugin's state, for the two pages that show it.
 *
 * A plugin can be wrong in three places and an operator has to be able to tell them apart:
 * refused at startup by the version check, refused before download by the SDK check, or accepted
 * by both and then broken in the browser. Only the first two are in the API payload; the third is
 * whatever this page load recorded, which is why the loader's diagnostics are read here too.
 */

import { Alert, AlertDescription, AlertTitle } from '@coldfront/ui';

import type { InstalledPlugin, PluginUiEntry } from '../api/generated/types.gen.js';
import { ApiError } from '../lib/api.js';
import { getBootstrap } from '../lib/bootstrap.js';
import { getPluginDiagnostics, type PluginDiagnostic } from '../plugins/loader.js';

export type PluginStatus = 'running' | 'refused' | 'absent';

export function pluginStatus(plugin: InstalledPlugin): PluginStatus {
  if (!plugin.is_local) {
    return 'absent';
  }
  return plugin.is_loaded ? 'running' : 'refused';
}

export const STATUS_LABEL: Record<PluginStatus, string> = {
  running: 'Running',
  refused: 'Not loaded',
  absent: 'Not installed',
};

/**
 * Why a plugin listed in PLUGINS is not running, in terms of what to change.
 *
 * The startup path warns and moves on rather than recording a reason, so this reconstructs the
 * only one it can check: the ColdFront version range the plugin declared.
 */
export function requirementSentence(plugin: InstalledPlugin): string {
  const { version } = getBootstrap();
  const { coldfront_min_version: min, coldfront_max_version: max } = plugin;

  if (min !== '' && max !== '') {
    return `It needs ColdFront ${min} to ${max}, and this is ${version}.`;
  }
  if (min !== '') {
    return `It needs ColdFront ${min} or later, and this is ${version}.`;
  }
  if (max !== '') {
    return `It needs ColdFront ${max} or earlier, and this is ${version}.`;
  }
  return 'It was refused at startup. The server log records why.';
}

/**
 * What the browser made of a bundle the server offered, on this page load.
 *
 * A bundle that loaded leaves no diagnostic, so `undefined` is the healthy answer -- but only for
 * a bundle the loader actually reached, which is why the states below read `compatible` first.
 */
export function bundleDiagnostic(bundle: PluginUiEntry): PluginDiagnostic | undefined {
  return getPluginDiagnostics().find((entry) => entry.id === bundle.id);
}

export type BundleState = 'loaded' | 'refused' | 'failed' | 'skipped';

export function bundleState(bundle: PluginUiEntry): BundleState {
  if (!bundle.compatible) {
    return 'refused';
  }
  const diagnostic = bundleDiagnostic(bundle);
  if (diagnostic === undefined) {
    return 'loaded';
  }
  return diagnostic.level === 'error' ? 'failed' : 'skipped';
}

export const BUNDLE_LABEL: Record<BundleState, string> = {
  loaded: 'Loaded',
  refused: 'Refused',
  failed: 'Failed',
  skipped: 'Skipped',
};

/**
 * The worst thing that happened to any of a plugin's bundles, or null when it ships none.
 *
 * One word in a table column, and it has to be the honest one: a bundle the server was happy to
 * serve and the browser could not import must not read the same as one that loaded.
 */
export function reactUiState(plugin: InstalledPlugin): BundleState | null {
  const states = plugin.ui.map(bundleState);

  for (const state of ['refused', 'failed', 'skipped'] as const) {
    if (states.includes(state)) {
      return state;
    }
  }
  return states.length === 0 ? null : 'loaded';
}

/** Everything wrong with one plugin, as sentences. Empty when it is behaving. */
export function pluginProblems(plugin: InstalledPlugin): string[] {
  const problems: string[] = [];

  if (pluginStatus(plugin) === 'refused') {
    problems.push(requirementSentence(plugin));
  }

  for (const bundle of plugin.ui) {
    // Only one of the two: an incompatible bundle also carries a diagnostic, saying the same
    // thing the server already said.
    if (!bundle.compatible) {
      problems.push(bundle.reason ?? 'Its interface was built for a different plugin SDK.');
      continue;
    }
    const diagnostic = bundleDiagnostic(bundle);
    if (diagnostic !== undefined) {
      problems.push(diagnostic.message);
    }
  }

  return problems;
}

/**
 * A failed request, said in the reader's terms.
 *
 * Both pages are superuser-only, so a 403 is the expected answer for most people rather than a
 * fault, and reading as an error would send them looking for a problem that is not there.
 */
export function LoadError({ error, subject }: { error: Error | null; subject: string }) {
  const status = error instanceof ApiError ? error.status : 0;

  if (status === 403) {
    return (
      <Alert>
        <AlertTitle>You do not have access to this page</AlertTitle>
        <AlertDescription>
          Only superusers can see which plugins this deployment runs.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="destructive">
      <AlertTitle>Could not load {subject}</AlertTitle>
      <AlertDescription>{error?.message ?? 'The server returned nothing.'}</AlertDescription>
    </Alert>
  );
}
