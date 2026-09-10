// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { ErrorBoundary } from '@coldfront/ui';
import type { ComponentType, ReactNode } from 'react';

import type { ObjectTab } from '../api/types.js';

/**
 * Where detail-page tabs live.
 *
 * Tabs are resolved from this registry at render time rather than being router routes. A tab is
 * not a page: it belongs to an object whose detail route already exists, and turning each one into
 * a route would mean adding routes after `createRouter`, which breaks match stability and deep
 * links. The detail route declares a single static `$tab` child instead, and this decides what to
 * put in it.
 *
 * Core tabs register here exactly as plugin tabs will, so the two are indistinguishable -- which
 * is the point: the mechanism plugins depend on is the one the host uses itself.
 */
export interface ObjectTabContext<T = unknown> {
  object: T;
  model: string;
}

export interface RegisteredTab<T = unknown> {
  /** Unique within a model. Also the URL segment: `/app/ras/allocations/1/<id>`. */
  id: string;
  model: string;
  label: string;
  component: ComponentType<ObjectTabContext<T>>;
  weight?: number;
  /** The plugin that contributed the tab, or undefined for a core one. */
  source?: string;
}

const registry = new Map<string, RegisteredTab[]>();

export function registerObjectTab<T>(tab: RegisteredTab<T>): void {
  const existing = registry.get(tab.model) ?? [];
  registry.set(tab.model, [...existing, tab as RegisteredTab]);
}

export function getObjectTabs(model: string): RegisteredTab[] {
  return [...(registry.get(model) ?? [])].sort(
    (a, b) => (a.weight ?? 1000) - (b.weight ?? 1000) || a.label.localeCompare(b.label),
  );
}

export function findObjectTab(model: string, id: string): RegisteredTab | undefined {
  return getObjectTabs(model).find((tab) => tab.id === id);
}

/**
 * Merge the tabs the server resolved for this object with the ones registered here.
 *
 * A React tab wins over a Python view of the same name: that is the per-tab strangler switch, and
 * it lets a plugin ship both halves and have the React one take over once the SPA is serving the
 * page. A server tab with no React counterpart stays reachable as a full page load.
 */
export interface MergedTab {
  id: string;
  label: string;
  badge: string | null;
  /** Rendered in-app when present; otherwise the client links out to `legacyUrl`. */
  component?: ComponentType<ObjectTabContext>;
  legacyUrl: string | null;
  source?: string;
}

export function mergeTabs(model: string, serverTabs: ObjectTab[]): MergedTab[] {
  const registered = getObjectTabs(model);
  const byId = new Map(registered.map((tab) => [tab.id, tab]));

  const merged: MergedTab[] = serverTabs.map((tab) => {
    const local = byId.get(tab.name);
    byId.delete(tab.name);
    return {
      id: tab.name,
      label: tab.label,
      badge: tab.badge,
      component: local?.component,
      legacyUrl: tab.legacy_url,
      source: local?.source,
    };
  });

  // A React tab with no server counterpart is one the SPA adds outright.
  for (const tab of byId.values()) {
    merged.push({
      id: tab.id,
      label: tab.label,
      badge: null,
      component: tab.component,
      legacyUrl: null,
      source: tab.source,
    });
  }

  return merged;
}

/**
 * Renders one tab's contents, contained.
 *
 * Every place a plugin contributes UI gets a boundary, so a tab that throws degrades to a message
 * in its own panel rather than blanking the detail page around it.
 */
export function ObjectTabOutlet({
  tab,
  object,
  model,
}: {
  tab: MergedTab;
  object: unknown;
  model: string;
}): ReactNode {
  const Component = tab.component;
  if (Component === undefined) {
    return null;
  }
  return (
    <ErrorBoundary label={`The ${tab.label} tab`}>
      <Component object={object} model={model} />
    </ErrorBoundary>
  );
}
