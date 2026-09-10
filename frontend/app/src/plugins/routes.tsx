// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Standalone plugin pages, merged into the route tree before `createRouter` runs.
 *
 * These are the only plugin contributions that become real routes. Detail tabs deliberately do
 * not: a tab belongs to an object whose route already exists, and adding routes after creation
 * (`router.update`) breaks match stability and 404s deep links during the window.
 *
 * Every plugin's pages live under a single statically-declared anchor, `/app/plugins/<base_url>/`,
 * mirroring the Django-side confinement in `plugins/urls.py`.
 */

import { Outlet, createRoute } from '@tanstack/react-router';
import { Alert, AlertDescription, AlertTitle, ErrorBoundary } from '@coldfront/ui';
import type { AnyRoute } from '@tanstack/react-router';
import type { PluginRoute } from '@coldfront/plugin-sdk';

import { Route as rootRoute } from '../routes/root.js';
import { getPluginRoutes } from './registry.js';

const PLUGINS_ANCHOR = '/plugins';

function PluginsLayout() {
  return <Outlet />;
}

function NoSuchPlugin() {
  return (
    <Alert>
      <AlertTitle>Page not found</AlertTitle>
      <AlertDescription>
        No installed plugin provides this page. It may have failed to load, or the plugin may no
        longer be enabled.
      </AlertDescription>
    </Alert>
  );
}

function buildRoute(parent: AnyRoute, descriptor: PluginRoute, source: string): AnyRoute {
  const Component = descriptor.component;

  const route: AnyRoute = createRoute({
    getParentRoute: () => parent,
    path: descriptor.path,
    component: () => (
      // Layer 5: a plugin page that throws shows an error where the page would be, inside the
      // host's chrome, rather than unmounting the app.
      <ErrorBoundary label={`The ${source} plugin page`}>
        <Component />
      </ErrorBoundary>
    ),
  });

  if (descriptor.children !== undefined && descriptor.children.length > 0) {
    route.addChildren(descriptor.children.map((child) => buildRoute(route, child, source)));
  }

  return route;
}

/**
 * Turn every committed route descriptor into a real route, grouped under its plugin's anchor.
 *
 * Called once, between the loader finishing and `createRouter`.
 *
 * Returns the anchor as a concretely-typed route with its children attached but not reflected in
 * its type. That containment is the point: plugin routes are only known at runtime, and letting
 * `AnyRoute` into the array `rootRoute.addChildren` receives widens the whole tree -- every core
 * route's search params and params degrade to `any`, silently, in files that never mentioned
 * plugins. Matching is a runtime concern, so the router still resolves these; only the compiler
 * is kept from seeing them, which is accurate, because nothing statically links to a plugin page.
 */
export function buildPluginAnchor() {
  const descriptors = getPluginRoutes();

  const anchor = createRoute({
    getParentRoute: () => rootRoute,
    path: PLUGINS_ANCHOR,
    component: PluginsLayout,
    notFoundComponent: NoSuchPlugin,
  });

  const byBaseUrl = new Map<string, { source: string; routes: PluginRoute[] }>();
  for (const descriptor of descriptors) {
    const existing = byBaseUrl.get(descriptor.baseUrl) ?? {
      source: descriptor.source,
      routes: [],
    };
    existing.routes.push(descriptor.route);
    byBaseUrl.set(descriptor.baseUrl, existing);
  }

  const pluginRoots = [...byBaseUrl.entries()].map(([baseUrl, { source, routes }]) => {
    const root: AnyRoute = createRoute({
      getParentRoute: () => anchor,
      path: baseUrl,
      component: PluginsLayout,
    });
    root.addChildren(routes.map((route) => buildRoute(root, route, source)));
    return root;
  });

  anchor.addChildren(pluginRoots as never);

  // The anchor is declared whether or not any plugin uses it, so /app/plugins/... resolves to the
  // "no such plugin" page rather than the app's generic 404 when a plugin failed to load.
  return anchor;
}
