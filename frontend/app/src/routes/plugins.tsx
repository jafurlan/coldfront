// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, createRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Alert, AlertDescription, AlertTitle, Badge, Skeleton, cn } from '@coldfront/ui';

import { installedPluginsQuery } from '../api/queries.js';
import type { InstalledPlugin } from '../api/generated/types.gen.js';
import {
  BUNDLE_LABEL,
  LoadError,
  STATUS_LABEL,
  pluginProblems,
  pluginStatus,
  reactUiState,
  type PluginStatus,
} from '../features/plugin-catalog.js';
import { Route as rootRoute } from './root.js';

export interface PluginSearch {
  q?: string;
}

/**
 * The plugins this deployment is configured with.
 *
 * Not an `ObjectListPage`: a plugin is not a model, so there is no `meta` to drive columns from,
 * nothing to sort server-side and nothing to page through. What the list is for is narrower than
 * a model listing anyway -- an operator confirming that what they installed is running.
 */
function PluginList() {
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const plugins = useQuery(installedPluginsQuery());

  if (plugins.isError) {
    return <LoadError error={plugins.error} subject="the plugin list" />;
  }

  // Left in PLUGINS order rather than sorted: that is the order they load in, and so the order
  // that decides which of two plugins wins a contested slot.
  const all = plugins.data ?? [];
  const filter = (q ?? '').trim().toLowerCase();
  const rows =
    filter === ''
      ? all
      : all.filter(
          (plugin) =>
            plugin.title.toLowerCase().includes(filter) ||
            plugin.name.toLowerCase().includes(filter),
        );

  // Resolved once: reading a plugin's problems consults the loader's diagnostics, and asking
  // again while rendering the same list is work for nothing.
  const troubled = all
    .map((plugin) => ({ plugin, problems: pluginProblems(plugin) }))
    .filter((entry) => entry.problems.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Plugins</h1>
          {!plugins.isPending && (
            <p className="text-sm text-muted-foreground">
              {all.length === 1
                ? '1 plugin configured'
                : `${String(all.length)} plugins configured`}
            </p>
          )}
        </div>
        <div className="flex-1" />
        <input
          type="search"
          value={q ?? ''}
          onChange={(event) =>
            void navigate({ search: (previous) => ({ ...previous, q: event.target.value }) })
          }
          placeholder="Filter plugins"
          aria-label="Filter plugins"
          className={cn(
            'h-9 w-56 rounded-md border border-border bg-background px-3 text-sm',
            'outline-none focus-visible:ring-2 focus-visible:ring-ring',
          )}
        />
      </div>

      {/*
        The one loud thing on the page, and only when it is earned. Everything a plugin can get
        wrong ends up here with the sentence that says what to change, so the table below can stay
        a quiet inventory.
      */}
      {troubled.length > 0 && (
        <Alert variant="warning">
          <AlertTitle>
            {troubled.length === 1
              ? 'One plugin needs attention'
              : `${String(troubled.length)} plugins need attention`}
          </AlertTitle>
          <AlertDescription>
            <ul className="mt-1 flex flex-col gap-1">
              {troubled.map(({ plugin, problems }) => (
                <li key={plugin.name}>
                  <Link
                    to="/core/plugins/$name"
                    params={{ name: plugin.name }}
                    className="font-medium hover:underline"
                  >
                    {plugin.title}
                  </Link>{' '}
                  {problems.join(' ')}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-muted/50">
            <tr>
              {['Plugin', 'Version', 'Author', 'Status', 'React UI'].map((header) => (
                <th
                  key={header}
                  scope="col"
                  className="px-3 py-2 text-left font-medium whitespace-nowrap text-muted-foreground"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {plugins.isPending ? (
              Array.from({ length: 3 }, (_, index) => (
                <tr key={index} className="border-t border-border">
                  {Array.from({ length: 5 }, (__, cell) => (
                    <td key={cell} className="px-3 py-2">
                      <Skeleton className="h-4 w-full" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">
                  {all.length === 0
                    ? 'No plugins are configured. Add one to PLUGINS in your ColdFront settings, then restart.'
                    : `Nothing matches “${(q ?? '').trim()}”.`}
                </td>
              </tr>
            ) : (
              rows.map((plugin) => <PluginRow key={plugin.name} plugin={plugin} />)
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PluginRow({ plugin }: { plugin: InstalledPlugin }) {
  const status = pluginStatus(plugin);

  return (
    <tr className="border-t border-border hover:bg-muted/40">
      <td className="px-3 py-2">
        <Link
          to="/core/plugins/$name"
          params={{ name: plugin.name }}
          className="font-medium hover:underline"
        >
          {plugin.title}
        </Link>
        {/* The dotted path is what goes in PLUGINS, so it is worth a line of its own. */}
        <div className="font-mono text-xs text-muted-foreground">{plugin.name}</div>
      </td>
      <td className="px-3 py-2 whitespace-nowrap">{plugin.installed_version || '—'}</td>
      <td className="px-3 py-2">{plugin.author?.name ?? '—'}</td>
      <td className="px-3 py-2">
        <StatusBadge status={status} />
      </td>
      <td className="px-3 py-2 whitespace-nowrap">
        <ReactUiCell plugin={plugin} />
      </td>
    </tr>
  );
}

function StatusBadge({ status }: { status: PluginStatus }) {
  return (
    <Badge
      variant={status === 'running' ? 'success' : status === 'refused' ? 'destructive' : 'outline'}
    >
      {STATUS_LABEL[status]}
    </Badge>
  );
}

/**
 * What became of the React bundles this plugin offers.
 *
 * Named for the bundles rather than for "interface" because a plugin with none here may still
 * contribute plenty on the Django side -- a dash means no React bundle, not no user interface.
 */
function ReactUiCell({ plugin }: { plugin: InstalledPlugin }) {
  const state = reactUiState(plugin);

  if (state === null) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <span className={state === 'loaded' ? undefined : 'text-destructive'}>
      {BUNDLE_LABEL[state]}
    </span>
  );
}

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/core/plugins',
  component: PluginList,
  validateSearch: (search: Record<string, unknown>): PluginSearch => ({
    q: typeof search.q === 'string' ? search.q : '',
  }),
});
