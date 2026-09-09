// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentType, ReactNode } from 'react';

/**
 * A model, as `"<app_label>.<model_name>"` -- the same key Python uses in
 * `PluginTemplateExtension.models` and in `registry["views"]`.
 */
export type ModelKey = string;

/** Every extension point accepts `weight` for ordering; lower sorts first, matching `ViewTab`. */
export interface Weighted {
  weight?: number;
}

//
// Manifest
//

export interface PluginManifest {
  /** Must equal the Python `PluginConfig.name`, so diagnostics line up across the two halves. */
  id: string;
  version: string;
  /** The SDK range this plugin was built against, e.g. `"^1.0"`. */
  sdk: string;
}

//
// Routes -- standalone plugin pages
//

/**
 * A page the plugin contributes. Paths are always relative to the plugin's own anchor,
 * `/app/plugins/<base_url>/`, mirroring the Django-side confinement in `plugins/urls.py`.
 * An absolute path is rejected at registration.
 */
export interface PluginRoute {
  path: string;
  component: ComponentType;
  children?: PluginRoute[];
}

//
// Object detail tabs -- a field-for-field port of Python's ViewTab
//

export interface ObjectTabContext<T = unknown> {
  object: T;
  model: ModelKey;
}

export interface ObjectTab<T = unknown> extends Weighted {
  /** Unique within `(plugin, model)`. Also the URL segment: `/app/ras/allocations/1/<id>`. */
  id: string;
  model: ModelKey;
  label: string;
  component: ComponentType<ObjectTabContext<T>>;
  /** A ColdFront permission string, e.g. `"ras.view_allocation"`. */
  permission?: string;
  /** Rendered beside the label. Evaluated per object, like `ViewTab.badge`. */
  badge?: (context: ObjectTabContext<T>) => ReactNode;
  /** Hide the tab when `badge` resolves to a falsy or zero value, like `ViewTab.hide_if_empty`. */
  hideIfEmpty?: boolean;
  /** Final say on visibility, evaluated per object, like `ViewTab.visible`. */
  visible?: (context: ObjectTabContext<T>) => boolean;
}

//
// Slots -- the React counterpart of PluginTemplateExtension
//

/**
 * The named injection points. These map one-to-one onto `PluginTemplateExtension`'s methods,
 * except `head()`, which existed only to inject `<script>`/`<link>` -- the entry module and the
 * `css` list on `PluginUIEntry` cover that now.
 */
export const SLOT_NAMES = [
  'app.navbar.items',
  'object.list.actions',
  'object.detail.actions',
  'object.detail.alerts',
  'object.detail.left',
  'object.detail.right',
  'object.detail.full',
] as const;

export type SlotName = (typeof SLOT_NAMES)[number];

export interface SlotContext<T = unknown> {
  /** The object being viewed, on detail slots. */
  object?: T;
  /** The model being listed or viewed. */
  model?: ModelKey;
}

export interface SlotEntry<T = unknown> extends Weighted {
  id: string;
  /** Restrict to these models. Omit (or `null`) to render for every model, like `models = None`. */
  models?: ModelKey[] | null;
  component: ComponentType<SlotContext<T>>;
}

//
// Tables
//

export interface TableColumn<T = unknown> extends Weighted {
  /**
   * Unique within the plugin. The host namespaces it as `<plugin>.<id>` so two plugins can use
   * the same id -- unlike `register_table_column` on the Python side, which raises on a
   * duplicate. Raising during SPA boot would take down the whole app.
   */
  id: string;
  header: string;
  cell?: ComponentType<{ row: T }>;
  /** The API field to sort on, when the column is sortable. */
  ordering?: string;
}

//
// Navigation
//

export interface NavItem extends Weighted {
  label: string;
  /** Relative to the plugin's anchor, as with routes. */
  path: string;
  permission?: string;
}

export interface NavGroup extends Weighted {
  label: string;
  items: NavItem[];
}

export interface NavMenu extends Weighted {
  label: string;
  icon?: string;
  groups: NavGroup[];
}

//
// The host handed to `register`
//

export interface PluginLogger {
  debug(message: string, ...args: unknown[]): void;
  warn(message: string, ...args: unknown[]): void;
  error(message: string, ...args: unknown[]): void;
}

export interface PluginHost {
  readonly manifest: PluginManifest;
  /** The plugin's anchor, e.g. `"/app/plugins/myplugin/"`. */
  readonly baseUrl: string;
  /** The `ui_settings` allowlisted subset of this plugin's `PLUGINS_CONFIG` entry. */
  readonly config: Readonly<Record<string, unknown>>;
  readonly log: PluginLogger;

  routes: {
    add(route: PluginRoute): void;
  };
  objectTabs: {
    add<T>(tab: ObjectTab<T>): void;
  };
  slots: {
    add<T>(slot: SlotName, entry: SlotEntry<T>): void;
  };
  tables: {
    addColumn<T>(model: ModelKey, column: TableColumn<T>): void;
  };
  nav: {
    addMenu(menu: NavMenu): void;
  };

  /**
   * Router and query client are resolved lazily: route descriptors collected during `register`
   * are turned into real routes only once every plugin has settled, so these do not exist yet
   * while `register` runs. Touching them too early throws with an explanatory message rather
   * than handing back `undefined`.
   */
  readonly navigate: (to: string) => void;
  readonly queryClient: unknown;
}

/** The default export every plugin entry module must provide. */
export type PluginRegister = (host: PluginHost) => void | Promise<void>;
