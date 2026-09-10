// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Project allocation summary -- the worked example of a ColdFront React plugin.
 *
 * Three contributions, all through the public SDK:
 *
 *   - a summary card on the project detail page, counting allocations by state and warning about
 *     ones near their end date;
 *   - a settings page of its own, where the expiry window is set;
 *   - a line in the shared Plugins sidebar menu pointing at it.
 *
 * Everything it imports -- React, TanStack, `@coldfront/ui` -- is external to this bundle and
 * resolved through the host's import map at runtime, so there is exactly one React and one query
 * cache in the page. `@coldfront/vite-preset` is what guarantees that; see `vite.config.ts`.
 */

import type { PluginHost, PluginManifest } from '@coldfront/plugin-sdk';
import type { ComponentType } from 'react';

import './index.css';
import { SettingsPage } from './settings-page.js';
import { SummaryCard } from './summary-card.js';

export const manifest: PluginManifest = {
  id: 'project_summary_plugin',
  version: '1.0.0',
  sdk: '^1.1',
};

/**
 * Close a component over the host.
 *
 * The host is handed to `register`, not to components, so each one is bound here. A named function
 * rather than an arrow so React DevTools and the host's error boundaries report the component by
 * name instead of "Anonymous".
 */
function withHost<P extends object>(
  Component: ComponentType<P & { host: PluginHost }>,
  host: PluginHost,
  displayName: string,
): ComponentType<P> {
  function Bound(props: P) {
    return <Component {...props} host={host} />;
  }
  Bound.displayName = displayName;
  return Bound;
}

export default function register(host: PluginHost): void {
  host.slots.add('object.detail.right', {
    id: 'allocation-summary',
    models: ['ras.project'],
    component: withHost(SummaryCard, host, 'ProjectAllocationSummary'),
  });

  host.routes.add({
    path: 'settings',
    component: withHost(SettingsPage, host, 'ProjectSummarySettings'),
  });

  // One line in the shared Plugins menu rather than a sidebar section of its own: this plugin has
  // a single page, and `addMenu` is for plugins with several.
  host.nav.addItem('Project summary', { label: 'Settings', path: 'settings' });
}
