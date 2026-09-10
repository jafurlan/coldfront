// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, createRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@coldfront/ui';

import { installedPluginQuery } from '../api/queries.js';
import type { InstalledPlugin, PluginUiEntry } from '../api/generated/types.gen.js';
import { Field } from '../features/object-detail.js';
import {
  BUNDLE_LABEL,
  LoadError,
  STATUS_LABEL,
  bundleDiagnostic,
  bundleState,
  pluginProblems,
  pluginStatus,
} from '../features/plugin-catalog.js';
import { getBootstrap } from '../lib/bootstrap.js';
import { shortDate } from '../components/object-link.js';
import { Route as rootRoute } from './root.js';

/**
 * One plugin: what it is, whether it is running, and what it contributes to this interface.
 *
 * Addressed by the dotted import path rather than a numeric id, because that is the identifier a
 * plugin actually has -- it is the string in PLUGINS, and it is what the Django page uses too, so
 * the two pages answer to the same URL under different prefixes.
 */
function PluginDetail() {
  const { name } = Route.useParams();
  const plugin = useQuery(installedPluginQuery(name));

  if (plugin.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (plugin.isError || plugin.data === undefined) {
    return <LoadError error={plugin.error} subject="this plugin" />;
  }

  const object = plugin.data;
  const status = pluginStatus(object);
  const problems = pluginProblems(object);
  const legacyUrl = `${getBootstrap().basePath}core/plugins/${encodeURIComponent(object.name)}/`;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link to="/core/plugins" className="text-sm text-muted-foreground hover:text-foreground">
          ← Plugins
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{object.title}</h1>
        <Badge
          variant={
            status === 'running' ? 'success' : status === 'refused' ? 'destructive' : 'outline'
          }
        >
          {STATUS_LABEL[status]}
        </Badge>
      </div>

      {object.summary !== '' && (
        <p className="-mt-3 text-sm text-muted-foreground">{object.summary}</p>
      )}

      {problems.length > 0 && (
        <Alert variant="warning">
          <AlertTitle>This plugin needs attention</AlertTitle>
          <AlertDescription>{problems.join(' ')}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label="Package">
                <span className="font-mono text-xs break-all">{object.name}</span>
              </Field>
              <Field label="Installed version">{object.installed_version || '—'}</Field>
              <Field label="Author">{object.author?.name ?? '—'}</Field>
              <Field label="Homepage">
                {object.homepage_url === '' ? (
                  '—'
                ) : (
                  <a href={object.homepage_url} className="hover:underline">
                    {object.homepage_url}
                  </a>
                )}
              </Field>
              <Field label="Requires ColdFront">{versionRange(object)}</Field>
              {object.description !== '' && object.description !== object.summary && (
                <div className="sm:col-span-2">
                  <Field label="Description">{object.description}</Field>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>React UI</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {object.ui.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                This plugin adds nothing to the React interface.
              </p>
            ) : (
              object.ui.map((bundle) => <Bundle key={bundle.id} bundle={bundle} />)
            )}
          </CardContent>
        </Card>
      </div>

      {/*
        Released versions come from the plugin catalog, which a deployment may not be talking to.
        An always-empty table headed "Version history" would say "we lost your data" rather than
        "there is none", so it appears only once there is something in it.
      */}
      {object.releases.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Version history</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    {['Version', 'Released', 'Minimum ColdFront', 'Maximum ColdFront'].map(
                      (header) => (
                        <th
                          key={header}
                          scope="col"
                          className="px-3 py-2 text-left font-medium whitespace-nowrap text-muted-foreground"
                        >
                          {header}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {object.releases.map((release) => (
                    <tr key={release.version} className="border-t border-border">
                      <td className="px-3 py-2">{release.version}</td>
                      <td className="px-3 py-2">{shortDate(release.date) || '—'}</td>
                      <td className="px-3 py-2">{release.coldfront_min_version || '—'}</td>
                      <td className="px-3 py-2">{release.coldfront_max_version || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        <a href={legacyUrl} className="hover:underline">
          Open in the classic interface ↗
        </a>
      </p>
    </div>
  );
}

/** One React bundle, and what became of it. */
function Bundle({ bundle }: { bundle: PluginUiEntry }) {
  const state = bundleState(bundle);
  const diagnostic = bundleDiagnostic(bundle);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{bundle.id}</span>
        <Badge
          variant={state === 'loaded' ? 'success' : state === 'skipped' ? 'warning' : 'destructive'}
        >
          {BUNDLE_LABEL[state]}
        </Badge>
      </div>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Module">
            <span className="font-mono text-xs break-all">{bundle.module}</span>
          </Field>
        </div>
        <Field label="Built for SDK">{bundle.sdk}</Field>
        <Field label="This ColdFront implements">{getBootstrap().sdk}</Field>
        {bundle.css.length > 0 && (
          <div className="sm:col-span-2">
            <Field label="Stylesheets">
              <ul className="flex flex-col gap-0.5 font-mono text-xs break-all">
                {bundle.css.map((href) => (
                  <li key={href}>{href}</li>
                ))}
              </ul>
            </Field>
          </div>
        )}
      </dl>

      {/*
        The server says what it offered; only the browser knows what happened next. Without this,
        a bundle the server was happy to serve and the browser could not import looks identical to
        one that loaded -- which is exactly the state that is hardest to diagnose.
      */}
      {bundle.reason !== null ? (
        <p className="text-sm text-destructive">{bundle.reason}</p>
      ) : (
        diagnostic !== undefined && (
          <p className="text-sm text-muted-foreground">In this browser: {diagnostic.message}</p>
        )
      )}
    </div>
  );
}

function versionRange(plugin: InstalledPlugin): string {
  const { coldfront_min_version: min, coldfront_max_version: max } = plugin;

  if (min !== '' && max !== '') {
    return `${min} to ${max}`;
  }
  if (min !== '') {
    return `${min} or later`;
  }
  if (max !== '') {
    return `${max} or earlier`;
  }
  return 'Any version';
}

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/core/plugins/$name',
  component: PluginDetail,
});
