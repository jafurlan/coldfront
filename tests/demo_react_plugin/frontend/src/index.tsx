// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Bundled into plugin.css by the Tailwind plugin; linked by Django via `inertia_styles`.
import './styles.css';

/**
 * The plugin bundle's entry point.
 *
 * ColdFront loads this module before Inertia mounts and merges the default export into its
 * component resolver. Keys are the fully-qualified component names the server asks for:
 * `plugins/<app_label>/<Name>`.
 *
 * Values are lazy importers, so a component's code is only fetched when a page actually uses it.
 */
export default {
  'plugins/demo_react_plugin/AllocationUsageCard': () =>
    import('./AllocationUsageCard'),
  'plugins/demo_react_plugin/AllocationUsagePage': () =>
    import('./AllocationUsagePage'),
};
