// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Suspense, lazy, useMemo } from 'react';
import type { ComponentType } from 'react';
import { usePage } from '@inertiajs/react';
import { loadComponent } from '../resolve';
import type { SlotComponent, SlotMap } from '../types';

/** One plugin contribution, resolved through the same path core pages use. */
function SlotEntry({ entry }: { entry: SlotComponent }) {
  const Component = useMemo(
    () =>
      lazy(async () => ({
        default: (await loadComponent(entry.component)) as ComponentType<
          Record<string, unknown>
        >,
      })),
    [entry.component]
  );

  return (
    <Suspense fallback={null}>
      <Component {...entry.props} />
    </Suspense>
  );
}

/**
 * Whether any plugin has contributed to a slot.
 *
 * Lets a page lay itself out around plugin content that may not exist -- the detail page gives
 * its second column real width only when something is going to occupy it.
 */
export function useHasSlot(name: string): boolean {
  const slots = (usePage().props.slots ?? {}) as SlotMap;
  return Boolean(slots[name]?.length);
}

/**
 * Render every plugin component registered for a named slot.
 *
 * The eight slot names match `PluginTemplateExtension`'s method names, so a plugin author moving
 * from the Django UI to the React one keeps the same vocabulary. A page with no plugins installed
 * renders nothing and costs nothing.
 */
export function Slot({ name }: { name: string }) {
  const slots = (usePage().props.slots ?? {}) as SlotMap;
  const entries = slots[name];
  if (!entries?.length) return null;

  return (
    <>
      {entries.map((entry, index) => (
        <SlotEntry key={`${entry.component}-${index}`} entry={entry} />
      ))}
    </>
  );
}
