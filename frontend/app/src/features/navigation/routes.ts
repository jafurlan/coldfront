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

/**
 * The same, for the pages that belong to no model, keyed by their Django URL name.
 *
 * Almost every page is one of the eight generic views over a model, and the table above covers
 * all of those. What is left is assembled in a view rather than driven by a queryset, so there is
 * no model to key on -- the URL name is what the menu already carries and what the server matches
 * against `SpaConfig.ported_views`.
 */
export const PORTED_VIEWS = {
  'core:plugin_list': '/core/plugins',
} as const;

/**
 * The create and edit pages that have landed, per model.
 *
 * Separate from PORTED_ROUTES because they are flipped separately: a model's list and detail can
 * be in the SPA while its form is still Django's, which is the state most models will be in for
 * a while. An "Add" button consults this to decide between a route and a full page load.
 */
export const FORM_ROUTES = {
  'ras.allocation': { add: '/ras/allocations/add', edit: '/ras/allocations/$id/edit' },
  'ras.project': { add: '/ras/projects/add', edit: '/ras/projects/$id/edit' },
} as const;

export type FormRouteModel = keyof typeof FORM_ROUTES;
export type AddPath = (typeof FORM_ROUTES)[FormRouteModel]['add'];
export type EditPath = (typeof FORM_ROUTES)[FormRouteModel]['edit'];

/** The in-app path for a model's create page, or null while it is still Django's. */
export function addPath(model: string): AddPath | null {
  return FORM_ROUTES[model as FormRouteModel]?.add ?? null;
}

export function editPath(model: string): EditPath | null {
  return FORM_ROUTES[model as FormRouteModel]?.edit ?? null;
}

export type PortedModel = keyof typeof PORTED_ROUTES;
export type PortedView = keyof typeof PORTED_VIEWS;
/** The literal paths, so a link built from one still typechecks against the route tree. */
export type PortedPath = (typeof PORTED_ROUTES)[PortedModel] | (typeof PORTED_VIEWS)[PortedView];

const warned = new Set<string>();

/**
 * A deployment claiming a page this bundle does not have.
 *
 * The server and the browser are versioned separately -- a partial deploy, or a `collectstatic`
 * that did not run -- so this is a condition rather than a bug. Falling back to the Django page
 * keeps the link working; the warning is how a developer who forgot a table entry finds out.
 */
function missing(key: string, table: string): null {
  if (import.meta.env.DEV && !warned.has(key)) {
    warned.add(key);
    console.warn(
      `[coldfront] ${key} is registered in SpaConfig but this bundle has no route for it. ` +
        `Falling back to the Django page. Add it to ${table}.`,
    );
  }
  return null;
}

/**
 * The in-app route this target points at, or null if following it means leaving the SPA.
 */
export function spaPath(target: NavigationTarget): PortedPath | null {
  if (!target.ported) {
    return null;
  }

  if (target.kind === 'url') {
    const view = target.view;
    if (view === null) {
      return null;
    }
    return PORTED_VIEWS[view as PortedView] ?? missing(view, 'PORTED_VIEWS');
  }

  const key = `${target.app}.${target.model}`;
  const path: PortedPath | undefined = PORTED_ROUTES[key as PortedModel];
  if (path === undefined) {
    return missing(key, 'PORTED_ROUTES');
  }

  // Only list pages are routable so far; a detail or add action still belongs to Django.
  return target.action === 'list' ? path : null;
}
