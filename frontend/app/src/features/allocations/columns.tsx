// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@tanstack/react-router';
import { Badge } from '@coldfront/ui';
import type { ReactNode } from 'react';

import type { Allocation } from '../../api/generated/types.gen.js';
import { GenericObjectLink } from '../../components/generic-object-link.js';

/** Status colours mirror the ChoiceSet the Django table renders from. */
const STATUS_VARIANTS: Record<
  string,
  'default' | 'secondary' | 'destructive' | 'success' | 'warning' | 'outline'
> = {
  active: 'success',
  approved: 'success',
  requested: 'warning',
  renew: 'warning',
  denied: 'destructive',
  revoked: 'destructive',
  expired: 'secondary',
};

function statusVariant(status: string | undefined) {
  return (status !== undefined && STATUS_VARIANTS[status]) || 'outline';
}

/**
 * How to render each column the model's `meta` offers.
 *
 * Keyed by the column id the Django table uses, so a user's saved column preference means the
 * same thing in both interfaces. A column with no entry here falls back to its raw value, which
 * keeps a newly added table column visible rather than blank.
 */
export const ALLOCATION_CELLS: Record<string, (row: Allocation) => ReactNode> = {
  id: (row) => <span className="tabular-nums text-muted-foreground">{row.id}</span>,
  slug: (row) => (
    <Link
      to="/ras/allocations/$id"
      params={{ id: String(row.id) }}
      className="font-medium text-primary hover:underline"
    >
      {row.slug || row.display}
    </Link>
  ),
  project: (row) => row.project?.display ?? '',
  owner: (row) => row.owner?.display ?? '',
  resource_object: (row) => <GenericObjectLink value={row.resource_object} />,
  status: (row) => <Badge variant={statusVariant(row.status)}>{row.status ?? '—'}</Badge>,
  description: (row) => row.description ?? '',
  justification: (row) => row.justification ?? '',
  start_date: (row) => row.start_date ?? '',
  end_date: (row) => row.end_date ?? '',
  created: (row) => (row.created ?? '').slice(0, 10),
  last_updated: (row) => (row.last_updated ?? '').slice(0, 10),
  tags: (row) => (
    <span className="flex flex-wrap gap-1">
      {(row.tags ?? []).map((tag) => (
        <Badge key={tag.id} variant="outline">
          {tag.display}
        </Badge>
      ))}
    </span>
  ),
};

export function renderCell(columnId: string, row: Allocation): ReactNode {
  const render = ALLOCATION_CELLS[columnId];
  if (render !== undefined) {
    return render(row);
  }

  // A column with no renderer above is one added since this file was written -- a custom field, a
  // plugin column. Showing its scalar value keeps it useful rather than blank; anything
  // structured needs a renderer, and rendering "[object Object]" would be worse than nothing.
  const value: unknown = (row as unknown as Record<string, unknown>)[columnId];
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
