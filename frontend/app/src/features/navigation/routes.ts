// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { NavigationTarget } from '../../api/types.js';

/**
 * The SPA route for each model whose page has landed.
 *
 * The server already says which models are ported, so this looks like a second source of truth --
 * and it is, deliberately. TanStack Router types `to` against the declared route tree, so a path
 * assembled from a server string cannot be a typed link; and the two disagreeing is a real
 * failure mode worth catching. `ported` without an entry here means the deployment claims a page
 * the bundle does not have, which would 404 on click. `spaPath` treats that as legacy and says so
 * in dev, which is the recoverable behaviour.
 *
 * Routes mirror the Django paths under /app, so each entry is its legacy URL minus the trailing
 * slash. Keep it that way: it is what makes the final cutover a prefix change.
 */
export const PORTED_ROUTES = {
  'ras.allocation': '/ras/allocations',
  'ras.project': '/ras/projects',
} as const;

export type PortedModel = keyof typeof PORTED_ROUTES;
/** The literal paths, so a link built from one still typechecks against the route tree. */
export type PortedPath = (typeof PORTED_ROUTES)[PortedModel];

const warned = new Set<string>();

/**
 * The in-app route this target points at, or null if following it means leaving the SPA.
 */
export function spaPath(target: NavigationTarget): PortedPath | null {
  if (target.kind !== 'model' || !target.ported) {
    return null;
  }

  const key = `${target.app}.${target.model}`;
  const path: PortedPath | undefined = PORTED_ROUTES[key as PortedModel];

  if (path === undefined) {
    if (import.meta.env.DEV && !warned.has(key)) {
      warned.add(key);
      console.warn(
        `[coldfront] ${key} is registered in SpaConfig.ported_models but this bundle has no ` +
          `route for it. Falling back to the Django page. Add it to PORTED_ROUTES.`,
      );
    }
    return null;
  }

  // Only list pages are routable so far; a detail or add action still belongs to Django.
  return target.action === 'list' ? path : null;
}
