// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Bundled into plugin.css by the Tailwind plugin; linked by Django via `inertia_styles`.
import './styles.css';

/**
 * The plugin bundle's entry point.
 *
 * ColdFront loads this module before Inertia mounts and merges the default export into its
 * component resolver. Keys are the fully-qualified names the server asks for --
 * `plugins/<app_label>/<Name>` -- and values are lazy importers, so a component's code is only
 * fetched by a page that uses it.
 *
 * Note what is *not* here: the configuration pages. They are an ordinary model behind the
 * generic React screens, so they need no entry in this map and no code in this bundle.
 */
export default {
  'plugins/allocation_summary_plugin/ProjectAllocationSummary': () =>
    import('./ProjectAllocationSummary'),
  'plugins/allocation_summary_plugin/ExpiringAllocationsAlert': () =>
    import('./ExpiringAllocationsAlert'),
};
