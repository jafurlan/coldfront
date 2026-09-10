// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * What the sidebar renders, and the two sources that feed it.
 *
 * A server menu arrives in `/api/navigation/`, already permission-filtered, naming models and
 * actions. A plugin's menu is registered in the browser and names that plugin's own routes.
 * Normalising both into one shape here is what lets a single component render them identically.
 *
 * The asymmetry worth knowing about is permissions: the server filters its own menus before
 * sending them, so nothing there can leak. A plugin's menu is filtered in the browser, which hides
 * a link but does not protect the page behind it -- the API is what enforces access.
 */

import type { NavigationItem, NavigationMenu } from '../../api/types.js';
import { getPluginNavItems, getPluginNavMenus, getPluginRoutes } from '../../plugins/registry.js';
import { addPath, targetPath, type AppPath } from './routes.js';

export interface SidebarButton {
  label: string;
  path: AppPath;
}

export interface SidebarItem {
  label: string;
  /**
   * Null when this build has no page for the item.
   *
   * Typed as a string rather than as `AppPath` because a plugin's routes are only known once its
   * bundle has registered, so they cannot be in the route tree's type. The sidebar casts at the
   * one place it renders them.
   */
  path: string | null;
  buttons: SidebarButton[];
}

export interface SidebarGroup {
  label: string;
  items: SidebarItem[];
}

export interface SidebarMenu {
  name: string;
  label: string;
  groups: SidebarGroup[];
}

function fromNavigationItem(item: NavigationItem): SidebarItem {
  const model = item.target.kind === 'model' ? `${item.target.app}.${item.target.model}` : null;

  return {
    label: item.label,
    path: targetPath(item.target),
    buttons: item.buttons.flatMap((button) => {
      // Only `add` has a page; a button for anything else would have nowhere to go.
      const path = button.action === 'add' && model !== null ? addPath(model) : null;
      return path === null ? [] : [{ label: button.label, path }];
    }),
  };
}

export function fromNavigation(menus: NavigationMenu[]): SidebarMenu[] {
  return menus.map((menu) => ({
    name: menu.name,
    label: menu.label,
    groups: menu.groups.map((group) => ({
      label: group.label,
      items: group.items.map(fromNavigationItem),
    })),
  }));
}

/** A plugin's anchor segment, taken from a route it registered, else its own id. */
function anchorFor(source: string): string {
  return getPluginRoutes().find((route) => route.source === source)?.baseUrl ?? source;
}

/** A plugin page's in-app path, under that plugin's own anchor. */
function pluginPath(source: string, path: string): string {
  return `/plugins/${anchorFor(source)}/${path}`.replace(/\/{2,}/g, '/').replace(/\/$/, '');
}

export function fromPlugins(): SidebarMenu[] {
  const menus = getPluginNavMenus().map((menu) => ({
    // Namespaced so a plugin cannot collide with a core menu's remembered open/closed state.
    name: `plugin:${menu.source}:${menu.label}`,
    label: menu.label,
    groups: menu.groups.map((group) => ({
      label: group.label,
      items: group.items.map((item) => ({
        label: item.label,
        path: pluginPath(menu.source, item.path),
        buttons: [],
      })),
    })),
  }));

  const shared = sharedPluginsMenu();
  return shared === null ? menus : [...menus, shared];
}

/**
 * The one "Plugins" menu that `host.nav.addItem` entries land in, grouped by heading.
 *
 * A plugin contributing one page should show up as one line in a shared section rather than
 * claiming a sidebar section of its own.
 */
function sharedPluginsMenu(): SidebarMenu | null {
  const entries = getPluginNavItems();
  if (entries.length === 0) {
    return null;
  }

  const groups = new Map<string, SidebarItem[]>();
  for (const entry of entries) {
    const items = groups.get(entry.group) ?? [];
    items.push({
      label: entry.item.label,
      path: pluginPath(entry.source, entry.item.path),
      buttons: [],
    });
    groups.set(entry.group, items);
  }

  return {
    name: 'plugin:shared',
    label: 'Plugins',
    groups: [...groups].map(([label, items]) => ({ label, items })),
  };
}
