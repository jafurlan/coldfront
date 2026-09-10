// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * `@coldfront/plugin-sdk` -- the contract between the ColdFront SPA and plugin UI bundles.
 *
 * A plugin's entry module exports a `manifest` and a default `register` function:
 *
 * ```ts
 * export const manifest: PluginManifest = { id: 'myplugin', version: '1.2.0', sdk: '^1.0' };
 *
 * export default function register(host: PluginHost) {
 *   host.objectTabs.add({ model: 'ras.allocation', id: 'cost', label: 'Cost', component: CostTab });
 * }
 * ```
 *
 * Every registration happens inside `register`; the host commits them atomically once it
 * returns. This mirrors the Python `Registry`, whose keys are immutable after initialization.
 */

export { SDK_VERSION, satisfies, sdkSatisfies } from './version.js';
export { assertReactIdentity, claimReactIdentity, hasHostReact } from './react-identity.js';
export { SLOT_NAMES } from './types.js';
export type {
  ModelKey,
  NavGroup,
  NavItem,
  NavMenu,
  ObjectTab,
  ObjectTabContext,
  PluginApi,
  PluginHost,
  PluginLogger,
  PluginManifest,
  PluginRegister,
  PluginRequestOptions,
  PluginRoute,
  SlotContext,
  SlotEntry,
  SlotName,
  TableColumn,
  Weighted,
} from './types.js';
