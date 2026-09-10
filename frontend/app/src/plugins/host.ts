// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The object handed to a plugin's `register` function.
 *
 * Every method writes into a staging registry rather than the live one; see registry.ts for why.
 */

import type {
  ObjectTab,
  PluginApi,
  PluginHost,
  PluginLogger,
  SlotEntry,
  TableColumn,
} from '@coldfront/plugin-sdk';

import { apiRequest } from '../lib/api.js';
import type { BootstrapPlugin } from '../lib/bootstrap.js';
import type { StagingRegistry } from './registry.js';

function makeLogger(id: string): PluginLogger {
  const prefix = `[coldfront:${id}]`;
  return {
    debug: (message, ...args) => console.debug(prefix, message, ...args),
    warn: (message, ...args) => console.warn(prefix, message, ...args),
    error: (message, ...args) => console.error(prefix, message, ...args),
  };
}

/**
 * Something that does not exist yet, wrapped so touching it says why.
 *
 * The router and query client are created after every plugin has registered, because plugin
 * routes are part of the tree they are built from. A plugin that captures `host.navigate` during
 * `register` and calls it later is fine; one that calls it *during* `register` would otherwise
 * get `undefined` and fail somewhere unrelated.
 */
function notYet(id: string, what: string): never {
  throw new Error(
    `Plugin "${id}" used host.${what} during register(). The ${what} does not exist until every ` +
      `plugin has registered, because plugin routes are part of the tree it is built from. ` +
      `Capture it and use it from a component or an event handler instead.`,
  );
}

/**
 * The API, as the plugin sees it.
 *
 * A thin binding over the host's own request helper rather than a second client: session auth,
 * CSRF, the `BASE_PATH` prefix and the 401 redirect are all decisions the deployment makes once,
 * and a plugin reimplementing them with bare `fetch` would get at least one of them wrong.
 *
 * A leading `/` is rejected. Plugin pages are confined to the plugin's anchor and its API calls
 * are confined to the API root for the same reason -- and `apiRequest` treats an absolute path as
 * "follow this server-supplied URL", which is not something a caller should be able to ask for
 * with a string it built itself.
 */
function makeApi(id: string): PluginApi {
  const request = <T>(path: string, options: Parameters<PluginApi['request']>[1] = {}) => {
    if (path.startsWith('/')) {
      throw new Error(
        `Plugin "${id}" requested the absolute path "${path}". host.api paths are relative to ` +
          `the API root, e.g. "ras/allocations/".`,
      );
    }
    return apiRequest<T>(path, options);
  };

  return {
    request,
    get: (path, params) => request(path, { params }),
  };
}

export interface HostServices {
  navigate: (to: string) => void;
  queryClient: unknown;
}

/**
 * Build the host for one plugin. `services` is filled in after the router exists; until then its
 * fields are undefined and the accessors below explain themselves rather than returning them.
 */
export function makeHost(
  plugin: BootstrapPlugin,
  staging: StagingRegistry,
  services: Partial<HostServices>,
): PluginHost {
  const appPath = `/app/plugins/${plugin.base_url}/`;

  return {
    manifest: { id: plugin.id, version: plugin.version, sdk: plugin.sdk },
    baseUrl: appPath,
    config: Object.freeze({ ...plugin.config }),
    log: makeLogger(plugin.id),
    api: makeApi(plugin.id),

    routes: {
      add: (route) => staging.addRoute(route),
    },
    // The generic parameters below exist for the plugin author, who gets a typed `object`/`row`
    // in their own component. The registry holds contributions from every plugin at once and so
    // is deliberately not parameterised; these casts are that boundary, and the only ones here.
    objectTabs: {
      add: (tab) => staging.addTab(tab as ObjectTab),
    },
    slots: {
      add: (slot, entry) => staging.addSlot(slot, entry as SlotEntry),
    },
    tables: {
      addColumn: (model, column) => staging.addColumn(model, column as TableColumn),
    },
    nav: {
      addMenu: (menu) => staging.addMenu(menu),
      addItem: (group, item) => staging.addNavItem(group, item),
    },

    get navigate() {
      return services.navigate ?? (() => notYet(plugin.id, 'navigate'));
    },
    get queryClient() {
      return services.queryClient ?? notYet(plugin.id, 'queryClient');
    },
  };
}
