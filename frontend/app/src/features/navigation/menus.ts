// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * What the sidebar renders, and the two sources that feed it.
 *
 * A plugin has two ways to reach the sidebar and they are not the same thing. A Django-side
 * `PluginMenu` arrives inside `/api/navigation/`, already permission-filtered by the server, and
 * points at server-rendered pages. A `host.nav.addMenu` from a React bundle points at that
 * plugin's own SPA routes, which the server knows nothing about. Normalising both into one shape
 * here is what lets a single component render them identically.
 *
 * The asymmetry worth knowing about is permissions: the server filters its own menus before
 * sending them, so nothing there can leak. A plugin's React menu is filtered in the browser,
 * which hides a link but does not protect the page behind it -- as on the Django side, the API is
 * what enforces access.
 */

import type { NavigationItem, NavigationMenu, NavigationTarget } from '../../api/types.js';
import { getPluginNavItems, getPluginNavMenus, getPluginRoutes } from '../../plugins/registry.js';
import { spaPath } from './routes.js';

export interface SidebarButton {
  label: string;
  href: string | undefined;
}

export interface SidebarItem {
  label: string;
  /** An in-app route, when the destination is inside the SPA. */
  path: string | null;
  /** A full page load, when it is not. */
  href: string | undefined;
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

function targetHref(target: NavigationTarget): string | undefined {
  if (target.kind === 'url') {
    return target.url ?? undefined;
  }
  return target.legacy_url ?? undefined;
}

function fromNavigationItem(item: NavigationItem): SidebarItem {
  return {
    label: item.label,
    path: spaPath(item.target),
    href: targetHref(item.target),
    buttons: item.buttons.map((button) => ({
      label: button.label,
      href: targetHref(button.target),
    })),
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
        // Always in-app: these point at routes the plugin registered under its own anchor.
        path: pluginPath(menu.source, item.path),
        href: undefined,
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
 * The mirror of `get_menus()` building a single Plugins menu out of
 * `registry["plugins"]["menu_items"]`. A plugin contributing one page should show up as one line
 * in a shared section rather than claiming a sidebar section of its own, and without this the
 * only way in was `addMenu`, which is the other shape.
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
      href: undefined,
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
