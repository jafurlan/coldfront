// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from 'react';

/**
 * How each model renders each of its columns.
 *
 * Keyed by the column ids the Django tables use, so a user's saved column preference means the
 * same thing in both interfaces, and one model's table renders the same wherever it appears --
 * its own list page, or a child table on some other model's detail page.
 *
 * A model with no entry, or a column with no renderer, falls through to `renderFallback`. That is
 * the normal case for a custom field or a plugin column, not an error.
 */
export type CellRenderer<T> = (row: T) => ReactNode;

const registry = new Map<string, Record<string, CellRenderer<never>>>();

export function registerCells<T>(model: string, cells: Record<string, CellRenderer<T>>): void {
  registry.set(model, {
    ...registry.get(model),
    ...(cells as Record<string, CellRenderer<never>>),
  });
}

/**
 * Render whatever the API returned for a column with no renderer of its own.
 *
 * Showing a scalar keeps a newly added column useful rather than blank. Anything structured gets
 * nothing: React throws on an object child, and that is exactly how a mistyped field reached the
 * browser once already -- the schema called a `{id, type, display}` dict a string, so TypeScript
 * accepted it and the page crashed on render.
 */
export function renderFallback(value: unknown): ReactNode {
  switch (typeof value) {
    case 'string':
      return value;
    case 'number':
    case 'bigint':
      return value.toString();
    case 'boolean':
      return value ? 'Yes' : 'No';
    default:
      return '';
  }
}

export function renderCell(model: string, columnId: string, row: unknown): ReactNode {
  const render = registry.get(model)?.[columnId];
  if (render !== undefined) {
    return (render as CellRenderer<unknown>)(row);
  }
  return renderFallback((row as Record<string, unknown>)[columnId]);
}
