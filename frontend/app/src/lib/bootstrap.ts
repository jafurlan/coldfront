// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The payload Django inlines into the shell.
 *
 * It is inlined rather than fetched so that `createRouter` can run on the first tick: the router
 * needs `appPath` before it can resolve the initial match, and a round trip there would show a
 * blank page on every navigation into the app.
 */
export interface BootstrapUser {
  id: number;
  username: string;
  display: string;
  email: string;
  is_staff: boolean;
  is_superuser: boolean;
}

export interface BootstrapPlugin {
  id: string;
  /** Python dotted path, e.g. `"coldfront.plugins.slurm"`. */
  package: string;
  label: string;
  name: string;
  version: string;
  base_url: string;
  sdk: string;
  compatible: boolean;
  /** Why the plugin was rejected, when `compatible` is false. */
  reason?: string;
  module: string;
  css: string[];
  config: Record<string, unknown>;
}

export interface Bootstrap {
  /** Deployment prefix including BASE_PATH, always leading and trailing slash: `"/"`, `"/cf/"`. */
  basePath: string;
  /** The router's basepath, e.g. `"/app"` or `"/cf/app"`. */
  appPath: string;
  /** Absolute API root, e.g. `"/api/"`. */
  apiRoot: string;
  staticUrl: string;
  csrfToken: string;
  user: BootstrapUser;
  version: string;
  debug: boolean;
  /** The plugin SDK version the server implements. */
  sdk: string;
  /** Milliseconds the loader allows for a bundle to download and for its register() to return. */
  pluginTimeouts?: { import: number; register: number };
  plugins: BootstrapPlugin[];
}

declare global {
  interface Window {
    __COLDFRONT__?: Bootstrap;
  }
}

let cached: Bootstrap | null = null;

export function getBootstrap(): Bootstrap {
  if (cached !== null) {
    return cached;
  }
  const payload = window.__COLDFRONT__;
  if (payload === undefined) {
    throw new Error(
      'ColdFront bootstrap payload is missing. The SPA must be served by SPAShellView, not from a static index.html.',
    );
  }
  cached = payload;
  return cached;
}
