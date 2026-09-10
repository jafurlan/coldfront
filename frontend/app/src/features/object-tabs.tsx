// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { ErrorBoundary } from '@coldfront/ui';
import type { ComponentType, ReactNode } from 'react';

import type { ModelViewMeta } from '../api/types.js';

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
 * Merge the tabs this build registers with the ones the server says the model has.
 *
 * The server contributes only the tabs that follow from a model's declared features -- changelog,
 * comments. Everything else is registered here, by the app for its own models or by a plugin
 * through `host.objectTabs.add`, and the two are deliberately indistinguishable once merged: the
 * mechanism a plugin depends on is the one the host uses itself.
 *
 * A tab registered here under a name the server also reports replaces it, which is how a richer
 * React changelog would take over from the generic one.
 */
export interface MergedTab {
  id: string;
  label: string;
  component?: ComponentType<ObjectTabContext>;
  source?: string;
}

export function mergeTabs(model: string, serverTabs: readonly ModelViewMeta[] = []): MergedTab[] {
  const registered = getObjectTabs(model);
  const byId = new Map(registered.map((tab) => [tab.id, tab]));

  const merged: MergedTab[] = serverTabs.map((tab) => {
    const local = byId.get(tab.name);
    byId.delete(tab.name);
    return { id: tab.name, label: tab.label, component: local?.component, source: local?.source };
  });

  for (const tab of byId.values()) {
    merged.push({ id: tab.id, label: tab.label, component: tab.component, source: tab.source });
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
