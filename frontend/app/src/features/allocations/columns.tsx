// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@tanstack/react-router';
import { Badge } from '@coldfront/ui';

import type { Allocation } from '../../api/generated/types.gen.js';
import { GenericObjectLink } from '../../components/generic-object-link.js';
import { ObjectRef, ProjectRef, TagList, shortDate } from '../../components/object-link.js';
import { registerCells } from '../cells.js';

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

export function registerAllocationCells(): void {
  registerCells<Allocation>('ras.allocation', {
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
    project: (row) => <ProjectRef value={row.project} />,
    owner: (row) => <ObjectRef model="users.user" value={row.owner} />,
    resource_object: (row) => <GenericObjectLink value={row.resource_object} />,
    status: (row) => <Badge variant={statusVariant(row.status)}>{row.status ?? '—'}</Badge>,
    tags: (row) => <TagList tags={row.tags} />,
    created: (row) => shortDate(row.created),
    last_updated: (row) => shortDate(row.last_updated),
  });
}
