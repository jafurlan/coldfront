// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentType } from 'react';
import { AppShell } from './ui/AppShell';
import type { PluginPageMap } from './types';

type PageModule = { default: ComponentType & { layout?: unknown } };

/** Core pages, bundled at build time. */
const corePages = import.meta.glob<PageModule>('./pages/**/*.tsx');

/** Pages contributed at runtime by plugin bundles. Populated before the app mounts. */
const pluginPages: PluginPageMap = {};

export function registerPluginPages(pages: PluginPageMap): void {
  Object.assign(pluginPages, pages);
}

/**
 * Map a server-supplied component name to a component.
 *
 * Resolution order:
 *   1. a page contributed by a plugin bundle
 *   2. a first-party page under ./pages
 *   3. the generic page for that kind — "ras/allocation/List" falls back to "Generic/List"
 *
 * Step 3 is what lets a plugin get a working React page with no JavaScript at all: it registers a
 * model, table and filterset in Python and the generic screen renders from the serialized props.
 *
 * Used for both pages and slot components; `resolve` wraps this to add the page layout.
 */
export async function loadComponent(name: string): Promise<ComponentType> {
  const loader = pluginPages[name] ?? corePages[`./pages/${name}.tsx`];
  let mod = loader ? ((await loader()) as PageModule) : undefined;

  if (!mod) {
    const kind = name.split('/').pop();
    const generic = corePages[`./pages/Generic/${kind}.tsx`];
    if (!generic) {
      const hint = name.startsWith('plugins/')
        ? ' Its plugin bundle did not register: check the console for a preceding' +
          ' "failed to load plugin bundle" error.'
        : '';
      throw new Error(
        `No Inertia component for "${name}" (and no Generic/${kind} fallback).${hint}`
      );
    }
    mod = await generic();
  }

  return mod.default;
}

/**
 * Resolve a page component and give it the persistent app shell.
 *
 * Only pages get a layout. Slot components resolve through `loadComponent` instead, since
 * wrapping one in the shell would nest a whole second sidebar inside the page.
 */
export async function resolve(name: string): Promise<ComponentType> {
  const page = (await loadComponent(name)) as ComponentType & {
    layout?: unknown;
  };
  // Persistent layout: the shell is not torn down and rebuilt on each navigation.
  if (page.layout === undefined) {
    page.layout = (content: React.ReactNode) => <AppShell>{content}</AppShell>;
  }
  return page;
}
