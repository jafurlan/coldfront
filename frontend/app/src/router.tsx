// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { QueryClient } from '@tanstack/react-query';
import { createRouter } from '@tanstack/react-router';

import { getBootstrap } from './lib/bootstrap.js';
import { hostServices } from './plugins/loader.js';
import { buildPluginAnchor } from './plugins/routes.js';
import {
  detailRoute as allocationDetailRoute,
  detailTabRoute as allocationDetailTabRoute,
} from './routes/allocation-detail.js';
import {
  addRoute as allocationAddRoute,
  editRoute as allocationEditRoute,
  requestRoute as allocationRequestRoute,
} from './routes/allocation-form.js';
import { Route as allocationsRoute } from './routes/allocations.js';
import { Route as indexRoute } from './routes/index.js';
import { Route as pluginDetailRoute } from './routes/plugin-detail.js';
import { Route as pluginsRoute } from './routes/plugins.js';
import {
  createRouteDefinition as projectCreateRoute,
  editRoute as projectEditRoute,
} from './routes/project-form.js';
import {
  detailRoute as projectDetailRoute,
  detailTabRoute as projectDetailTabRoute,
} from './routes/project-detail.js';
import { Route as projectsRoute } from './routes/projects.js';
import { Route as rootRoute } from './routes/root.js';

export function createAppRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Object-level permissions are evaluated server-side per request, so a cached list can
        // legitimately differ from what the user may now see. Keep the window short.
        staleTime: 30_000,
        retry: (failureCount, error) =>
          failureCount < 2 && !(error instanceof Error && error.name === 'ApiError'),
      },
    },
  });

  // The route tree is assembled here, once, rather than mutated after creation. Plugin routes
  // are merged in below -- they are already registered, because the loader runs to completion
  // before this is called. Adding them afterwards via router.update() would break match
  // stability and 404 deep links for as long as the window lasted.
  const routeTree = rootRoute.addChildren([
    indexRoute,
    allocationsRoute,
    allocationAddRoute,
    allocationRequestRoute,
    allocationEditRoute,
    allocationDetailRoute.addChildren([allocationDetailTabRoute]),
    projectsRoute,
    projectCreateRoute,
    projectEditRoute,
    projectDetailRoute.addChildren([projectDetailTabRoute]),
    pluginsRoute,
    pluginDetailRoute,
    buildPluginAnchor(),
  ]);

  const router = createRouter({
    routeTree,
    context: { queryClient },
    // Django owns the URL space outside /app, so the router must know its prefix -- including
    // whatever BASE_PATH puts in front of it.
    basepath: getBootstrap().appPath,
    defaultPreload: 'intent',
  });

  // Now that both exist, fill in what the plugin hosts were handed lazily. A plugin that
  // captured host.navigate during register() can use it from here on; one that called it during
  // register() already got an explanatory error instead of undefined.
  hostServices.navigate = (to: string) => void router.navigate({ to });
  hostServices.queryClient = queryClient;

  return { router, queryClient };
}

export type AppRouter = ReturnType<typeof createAppRouter>['router'];

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}
