// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import { Alert, AlertDescription, AlertTitle, Badge, Button } from '@coldfront/ui';

import { getBootstrap } from '../lib/bootstrap.js';

export interface RouterContext {
  queryClient: QueryClient;
}

function AppLayout() {
  const { user, version, basePath } = getBootstrap();

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-7xl items-center gap-4 px-6 py-3">
          <Link to="/" className="text-base font-semibold tracking-tight">
            ColdFront
          </Link>
          <Badge variant="outline">{version}</Badge>
          <div className="flex-1" />
          <span className="text-sm text-muted-foreground">{user.display || user.username}</span>
          <Button variant="outline" size="sm" asChild>
            <a href={`${basePath}`}>Classic UI</a>
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}

function NotFound() {
  return (
    <Alert>
      <AlertTitle>Page not found</AlertTitle>
      <AlertDescription>
        This part of ColdFront has not been ported yet, or the address is wrong.
      </AlertDescription>
    </Alert>
  );
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: AppLayout,
  notFoundComponent: NotFound,
});
