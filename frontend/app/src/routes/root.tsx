// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, Outlet, createRootRouteWithContext, useRouterState } from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import { Alert, AlertDescription, AlertTitle, Button, MenuIcon, cn } from '@coldfront/ui';
import { useState } from 'react';

import { AppSidebar } from '../features/navigation/sidebar.js';
import { PluginDiagnostics } from '../plugins/diagnostics.js';
import { Slot } from '../plugins/slots.js';
import { getBootstrap } from '../lib/bootstrap.js';

export interface RouterContext {
  queryClient: QueryClient;
}

function AppLayout() {
  const { user, version, basePath } = getBootstrap();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  // The drawer remembers which page it was opened over rather than whether it is open, so any
  // navigation closes it -- including a browser Back, which no click handler would catch.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const drawerOpen = openedAt === pathname;
  const closeDrawer = () => setOpenedAt(null);

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-4">
        <Button
          variant="ghost"
          size="sm"
          className="lg:hidden"
          aria-expanded={drawerOpen}
          aria-controls="app-sidebar"
          onClick={() => setOpenedAt(drawerOpen ? null : pathname)}
        >
          <MenuIcon className="size-4" />
          <span className="sr-only">{drawerOpen ? 'Close menu' : 'Open menu'}</span>
        </Button>

        <Link to="/" className="text-base font-semibold tracking-tight">
          ColdFront
        </Link>

        <div className="flex-1" />

        <Slot name="app.navbar.items" />

        <span className="hidden text-sm text-muted-foreground sm:inline">
          {user.display || user.username}
        </span>
        <Button variant="outline" size="sm" asChild>
          <a href={basePath}>Classic interface</a>
        </Button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/*
          Below lg the sidebar is a drawer over the page; at lg and up it is a column beside it,
          sticky under the header so a long list scrolls the page and not the menu.
        */}
        <aside
          id="app-sidebar"
          className={cn(
            'w-64 shrink-0 border-r border-sidebar-border bg-sidebar',
            'max-lg:fixed max-lg:inset-y-14 max-lg:z-20 max-lg:shadow-lg',
            'lg:sticky lg:top-14 lg:block lg:h-[calc(100svh-3.5rem)]',
            !drawerOpen && 'max-lg:hidden',
          )}
        >
          <AppSidebar onNavigate={closeDrawer} />
        </aside>

        {drawerOpen && (
          <button
            type="button"
            aria-label="Close menu"
            onClick={closeDrawer}
            className="fixed inset-0 top-14 z-10 bg-foreground/20 lg:hidden"
          />
        )}

        <main className="min-w-0 flex-1 px-6 py-8">
          <div className="mx-auto w-full max-w-6xl">
            <PluginDiagnostics />
            <Outlet />
          </div>
        </main>
      </div>

      <footer className="shrink-0 border-t border-border px-4 py-2 text-xs text-muted-foreground">
        ColdFront {version}
      </footer>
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
