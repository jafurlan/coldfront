// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { QueryClient } from '@tanstack/react-query';
import { createRouter } from '@tanstack/react-router';

import { getBootstrap } from './lib/bootstrap.js';
import { detailRoute, detailTabRoute } from './routes/allocation-detail.js';
import { Route as allocationsRoute } from './routes/allocations.js';
import { Route as indexRoute } from './routes/index.js';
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
  // are merged into this tree before createRouter runs (see the loader in a later phase); adding
  // them afterwards via router.update() would break match stability and deep links.
  const routeTree = rootRoute.addChildren([
    indexRoute,
    allocationsRoute,
    detailRoute,
    detailTabRoute,
  ]);

  const router = createRouter({
    routeTree,
    context: { queryClient },
    // Django owns the URL space outside /app, so the router must know its prefix -- including
    // whatever BASE_PATH puts in front of it.
    basepath: getBootstrap().appPath,
    defaultPreload: 'intent',
  });

  return { router, queryClient };
}

export type AppRouter = ReturnType<typeof createAppRouter>['router'];

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}
