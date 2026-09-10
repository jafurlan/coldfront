// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Where a plugin's contributions land, and how they get there atomically.
 *
 * A plugin registers everything inside its `register` function. Nothing it registers is visible
 * to the app until that function returns successfully: registrations accumulate in a staging
 * area and are committed in one step. A plugin that throws halfway through therefore contributes
 * nothing, rather than half a nav menu and no routes -- the failure mode that makes a broken
 * plugin look like a broken host.
 *
 * This mirrors the Python `Registry`, whose top-level keys are immutable once initialized.
 */

import type {
  ModelKey,
  NavItem,
  NavMenu,
  ObjectTab,
  PluginRoute,
  SlotEntry,
  SlotName,
  TableColumn,
} from '@coldfront/plugin-sdk';
import { SLOT_NAMES } from '@coldfront/plugin-sdk';

import { registerObjectTab } from '../features/object-tabs.js';

/** Anything a plugin contributes carries the plugin it came from, for diagnostics and ordering. */
export interface Sourced {
  source: string;
}

export type RegisteredSlotEntry = SlotEntry & Sourced;
export type RegisteredColumn = TableColumn & Sourced;
export type RegisteredNavMenu = NavMenu & Sourced;
/** One entry in the shared Plugins menu: the heading it sits under, plus the item itself. */
export interface RegisteredNavItem extends Sourced {
  group: string;
  item: NavItem;
}
export interface RegisteredRoute extends Sourced {
  /** The plugin's anchor segment under /app/plugins/. */
  baseUrl: string;
  route: PluginRoute;
}

const slots = new Map<SlotName, RegisteredSlotEntry[]>();
const tableColumns = new Map<ModelKey, RegisteredColumn[]>();
const navMenus: RegisteredNavMenu[] = [];
const navItems: RegisteredNavItem[] = [];
const routes: RegisteredRoute[] = [];

function byWeight<T extends { weight?: number }>(a: T, b: T) {
  return (a.weight ?? 1000) - (b.weight ?? 1000);
}

export function getSlotEntries(slot: SlotName): RegisteredSlotEntry[] {
  return [...(slots.get(slot) ?? [])].sort(byWeight);
}

export function getPluginColumns(model: ModelKey): RegisteredColumn[] {
  return [...(tableColumns.get(model) ?? [])].sort(byWeight);
}

export function getPluginNavMenus(): RegisteredNavMenu[] {
  return [...navMenus].sort(byWeight);
}

export function getPluginNavItems(): RegisteredNavItem[] {
  return [...navItems].sort((a, b) => (a.item.weight ?? 1000) - (b.item.weight ?? 1000));
}

export function getPluginRoutes(): RegisteredRoute[] {
  return [...routes];
}

/** Test seam: the stores are module-level singletons, so a test needs a way back to empty. */
export function resetPluginRegistry(): void {
  slots.clear();
  tableColumns.clear();
  navMenus.length = 0;
  navItems.length = 0;
  routes.length = 0;
}

export interface StagedRegistrations {
  tabs: (ObjectTab & Sourced)[];
  slots: [SlotName, RegisteredSlotEntry][];
  columns: [ModelKey, RegisteredColumn][];
  menus: RegisteredNavMenu[];
  navItems: RegisteredNavItem[];
  routes: RegisteredRoute[];
}

export interface StagingRegistry {
  readonly staged: StagedRegistrations;
  /** True once `commit` has run; further registration is a programming error. */
  readonly sealed: boolean;
  addTab(tab: ObjectTab): void;
  addSlot(slot: SlotName, entry: SlotEntry): void;
  addColumn(model: ModelKey, column: TableColumn): void;
  addMenu(menu: NavMenu): void;
  addNavItem(group: string, item: NavItem): void;
  addRoute(route: PluginRoute): void;
  commit(): void;
}

const SLOT_SET = new Set<string>(SLOT_NAMES);

export function createStagingRegistry(source: string, baseUrl: string): StagingRegistry {
  const staged: StagedRegistrations = {
    tabs: [],
    slots: [],
    columns: [],
    menus: [],
    navItems: [],
    routes: [],
  };
  let sealed = false;

  function guard(what: string) {
    if (sealed) {
      // Registering after `register` returns would land outside the atomic commit, so the
      // contribution could not be rolled back with the rest if something later failed.
      throw new Error(
        `Plugin "${source}" tried to register ${what} after its register() returned. All ` +
          `registration must happen synchronously inside register().`,
      );
    }
  }

  return {
    staged,
    get sealed() {
      return sealed;
    },

    addTab(tab) {
      guard('an object tab');
      if (!tab.id || !tab.model) {
        throw new Error(`Plugin "${source}" registered an object tab without an id and model.`);
      }
      staged.tabs.push({ ...tab, source });
    },

    addSlot(slot, entry) {
      guard(`slot content`);
      if (!SLOT_SET.has(slot)) {
        throw new Error(
          `Plugin "${source}" registered content for unknown slot "${slot}". Known slots: ` +
            `${SLOT_NAMES.join(', ')}.`,
        );
      }
      staged.slots.push([slot, { ...entry, source }]);
    },

    addColumn(model, column) {
      guard('a table column');
      // Namespaced rather than rejected. register_table_column raises on a duplicate id, which is
      // right for a Python import error at startup; raising here would take down the whole SPA
      // because two unrelated plugins happened to pick the same column name.
      staged.columns.push([model, { ...column, id: `${source}.${column.id}`, source }]);
    },

    addMenu(menu) {
      guard('a nav menu');
      staged.menus.push({ ...menu, source });
    },

    addNavItem(group, item) {
      guard('a nav item');
      if (item.path.startsWith('/')) {
        // Same confinement as routes: a nav item points at one of the plugin's own pages.
        throw new Error(
          `Plugin "${source}" registered an absolute nav item path "${item.path}". Plugin nav ` +
            `items are relative to /app/plugins/${baseUrl}/.`,
        );
      }
      staged.navItems.push({ source, group, item });
    },

    addRoute(route) {
      guard('a route');
      if (route.path.startsWith('/')) {
        // Plugin pages are confined to their own anchor, mirroring plugins/urls.py. An absolute
        // path would let a plugin claim a core URL.
        throw new Error(
          `Plugin "${source}" registered an absolute route path "${route.path}". Plugin routes ` +
            `are relative to /app/plugins/${baseUrl}/.`,
        );
      }
      staged.routes.push({ source, baseUrl, route });
    },

    commit() {
      if (sealed) {
        return;
      }
      sealed = true;

      for (const tab of staged.tabs) {
        // Straight into the same registry core tabs use, so nothing downstream can tell a plugin
        // tab from a built-in one.
        registerObjectTab({
          id: tab.id,
          model: tab.model,
          label: tab.label,
          component: tab.component,
          weight: tab.weight,
          source: tab.source,
        });
      }
      for (const [slot, entry] of staged.slots) {
        slots.set(slot, [...(slots.get(slot) ?? []), entry]);
      }
      for (const [model, column] of staged.columns) {
        tableColumns.set(model, [...(tableColumns.get(model) ?? []), column]);
      }
      navMenus.push(...staged.menus);
      navItems.push(...staged.navItems);
      routes.push(...staged.routes);
    },
  };
}
