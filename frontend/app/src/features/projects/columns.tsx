// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@tanstack/react-router';
import { Badge } from '@coldfront/ui';

import type { Project, ProjectInvite, ProjectUser } from '../../api/generated/types.gen.js';
import { LegacyObjectLink, ProjectRef, TagList, shortDate } from '../../components/object-link.js';
import { registerCells } from '../cells.js';

/** Matches the colours `ProjectInviteStatusColumn` renders in the Django table. */
const INVITE_VARIANTS: Record<string, 'secondary' | 'success' | 'warning' | 'outline'> = {
  pending: 'secondary',
  expired: 'warning',
  accepted: 'success',
};

/**
 * A count that links to the tab listing what it counts, the way `LinkedCountColumn` does.
 *
 * The Django column reverses `ras:project_users`; here the same destination is a tab on the
 * project's own SPA page, so the link stays in-app.
 */
function CountLink({ project, tab, value }: { project: number; tab: string; value: number }) {
  if (value === 0) {
    return <span className="tabular-nums text-muted-foreground">0</span>;
  }
  return (
    <Link
      to="/ras/projects/$id/$tab"
      params={{ id: String(project), tab }}
      className="tabular-nums text-primary hover:underline"
    >
      {value}
    </Link>
  );
}

export function registerProjectCells(): void {
  registerCells<Project>('ras.project', {
    id: (row) => <span className="tabular-nums text-muted-foreground">{row.id}</span>,
    name: (row) => (
      <Link
        to="/ras/projects/$id"
        params={{ id: String(row.id) }}
        className="font-medium text-primary hover:underline"
      >
        {row.name}
      </Link>
    ),
    owner: (row) => <LegacyObjectLink value={row.owner} />,
    group: (row) => <LegacyObjectLink value={row.group} />,
    tenant: (row) => <LegacyObjectLink value={row.tenant} />,
    user_count: (row) => <CountLink project={row.id} tab="users" value={row.user_count} />,
    allocation_count: (row) => (
      <CountLink project={row.id} tab="allocations" value={row.allocation_count} />
    ),
    tags: (row) => <TagList tags={row.tags} />,
    created: (row) => shortDate(row.created),
    last_updated: (row) => shortDate(row.last_updated),
  });

  registerCells<ProjectUser>('ras.projectuser', {
    id: (row) => <span className="tabular-nums text-muted-foreground">{row.id}</span>,
    user: (row) => <LegacyObjectLink value={row} />,
    project: (row) => <ProjectRef value={row.project} />,
    created: (row) => shortDate(row.created),
    last_updated: (row) => shortDate(row.last_updated),
  });

  registerCells<ProjectInvite>('ras.projectinvite', {
    id: (row) => <span className="tabular-nums text-muted-foreground">{row.id}</span>,
    email: (row) => (
      <LegacyObjectLink value={{ display: row.email, display_url: row.display_url }} />
    ),
    project: (row) => <ProjectRef value={row.project} />,
    invited_by: (row) => <LegacyObjectLink value={row.invited_by} />,
    status: (row) => <Badge variant={INVITE_VARIANTS[row.status] ?? 'outline'}>{row.status}</Badge>,
    created: (row) => shortDate(row.created),
    last_updated: (row) => shortDate(row.last_updated),
  });
}
