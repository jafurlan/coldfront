// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Named injection points -- the React counterpart of `PluginTemplateExtension`.
 *
 * Layer 5 of the isolation story lives here: every contributed component renders inside its own
 * error boundary, so a plugin that throws during render blanks its own slot and nothing else.
 */

import { ErrorBoundary } from '@coldfront/ui';
import type { ModelKey, SlotName } from '@coldfront/plugin-sdk';

import { getSlotEntries } from './registry.js';

export interface SlotProps<T = unknown> {
  name: SlotName;
  /** Restricts which entries render; an entry with no `models` renders everywhere. */
  model?: ModelKey;
  object?: T;
}

export function Slot<T>({ name, model, object }: SlotProps<T>) {
  const entries = getSlotEntries(name).filter(
    (entry) => entry.models == null || (model !== undefined && entry.models.includes(model)),
  );

  if (entries.length === 0) {
    return null;
  }

  return (
    <>
      {entries.map((entry) => {
        const Component = entry.component;
        return (
          <ErrorBoundary
            key={`${entry.source}.${entry.id}`}
            label={`${entry.source} (${name})`}
            // Slot content is supplementary by definition, so a failure renders nothing rather
            // than an error card in the middle of a page the user came for.
            fallback={() => null}
          >
            <Component object={object} model={model} />
          </ErrorBoundary>
        );
      })}
    </>
  );
}
