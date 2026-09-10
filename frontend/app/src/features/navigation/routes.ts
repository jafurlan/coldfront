// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Where each model's pages live.
 *
 * The client owns its URL space. The server sends intent -- a model and an action -- and this is
 * the only place that turns intent into a path, so a link is typed against the route tree rather
 * than assembled from a string the server built.
 *
 * A model absent from this table has no pages. That is a statement about this build, and the
 * things that link to objects consult it rather than assuming: a reference to a model with no page
 * renders as text, not as a link to nowhere.
 */

import type { NavigationTarget } from '../../api/types.js';

export const ROUTES = {
  'ras.allocation': {
    list: '/ras/allocations',
    detail: '/ras/allocations/$id',
    add: '/ras/allocations/add',
    edit: '/ras/allocations/$id/edit',
  },
  'ras.project': {
    list: '/ras/projects',
    detail: '/ras/projects/$id',
    add: '/ras/projects/add',
    edit: '/ras/projects/$id/edit',
  },
} as const;

/** Screens that belong to no model, named by the page name the server sends. */
export const PAGES = {
  plugins: '/core/plugins',
} as const;

export type RoutedModel = keyof typeof ROUTES;
export type PageName = keyof typeof PAGES;

export type ListPath = (typeof ROUTES)[RoutedModel]['list'];
export type DetailPath = (typeof ROUTES)[RoutedModel]['detail'];
export type AddPath = (typeof ROUTES)[RoutedModel]['add'];
export type EditPath = (typeof ROUTES)[RoutedModel]['edit'];
export type PagePath = (typeof PAGES)[PageName];

/** Any path this table can produce. Kept as literals so `<Link to>` stays typed. */
export type AppPath = ListPath | DetailPath | AddPath | EditPath | PagePath;

function routes(model: string) {
  return ROUTES[model as RoutedModel] as (typeof ROUTES)[RoutedModel] | undefined;
}

export function listPath(model: string): ListPath | null {
  return routes(model)?.list ?? null;
}

export function detailPath(model: string): DetailPath | null {
  return routes(model)?.detail ?? null;
}

export function addPath(model: string): AddPath | null {
  return routes(model)?.add ?? null;
}

export function editPath(model: string): EditPath | null {
  return routes(model)?.edit ?? null;
}

/** The route a navigation item points at, or null when this build has no page for it. */
export function targetPath(target: NavigationTarget): AppPath | null {
  if (target.kind === 'page') {
    return target.page === null ? null : (PAGES[target.page as PageName] ?? null);
  }
  return target.action === 'list' ? listPath(`${target.app}.${target.model}`) : null;
}
