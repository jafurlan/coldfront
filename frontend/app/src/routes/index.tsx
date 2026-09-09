// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { createRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@coldfront/ui';

import { apiRequest } from '../lib/api.js';
import { getBootstrap } from '../lib/bootstrap.js';
import { Route as rootRoute } from './root.js';

interface AuthenticationCheck {
  id: number;
  username: string;
  display: string;
}

/**
 * The landing page doubles as the foundation's end-to-end check: it renders from the inlined
 * bootstrap payload and separately calls the API with the session cookie, so a broken shell, a
 * broken import map and a broken API path each look different.
 */
function AppIndex() {
  const bootstrap = getBootstrap();
  const { data, error, isPending } = useQuery({
    queryKey: ['authentication-check'],
    queryFn: () => apiRequest<AuthenticationCheck>('authentication-check/'),
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">ColdFront</h1>
        <p className="text-sm text-muted-foreground">
          The React interface. Pages are being ported app by app; anything not yet here is still
          served by the classic UI.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Session</CardTitle>
          <CardDescription>Live call to the REST API using the session cookie.</CardDescription>
        </CardHeader>
        <CardContent>
          {isPending ? (
            <Skeleton className="h-5 w-48" />
          ) : error !== null ? (
            <Alert variant="destructive">
              <AlertTitle>Could not reach the API</AlertTitle>
              <AlertDescription>{error.message}</AlertDescription>
            </Alert>
          ) : (
            <p className="text-sm">
              Authenticated as <span className="font-medium">{data.username}</span>
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Plugins</CardTitle>
          <CardDescription>
            UI bundles contributed by installed plugins, loaded at runtime through the page&apos;s
            import map.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {bootstrap.plugins.length === 0 ? (
            <p className="text-sm text-muted-foreground">No plugin UI entries are installed.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {bootstrap.plugins.map((plugin) => (
                <li key={plugin.id} className="flex items-center gap-2 text-sm">
                  <span className="font-medium">{plugin.id}</span>
                  <span className="text-muted-foreground">{plugin.version}</span>
                  <Badge variant={plugin.compatible ? 'success' : 'destructive'}>
                    {plugin.compatible ? 'compatible' : (plugin.reason ?? 'incompatible')}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: AppIndex,
});
