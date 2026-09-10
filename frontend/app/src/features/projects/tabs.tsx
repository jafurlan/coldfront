// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The project detail page's child tabs: Users, Invites and Allocations.
 *
 * Each replaces a `generic.ObjectChildrenView` -- a table of one model's rows scoped to the
 * project. They register through `registerObjectTab`, the same call `host.objectTabs.add` commits
 * into, so a plugin contributing a project tab is indistinguishable from these.
 *
 * The Publications, Funding and Changelog tabs stay on the Django side for now and the detail page
 * links out to them: `ris`'s filtersets cannot scope publications or funding to a project, and the
 * changelog is a generic feature rather than a project one.
 */

import {
  rasAllocationsList,
  rasProjectInvitesList,
  rasProjectUsersList,
} from '../../api/generated/sdk.gen.js';
import type { Allocation, ProjectInvite, ProjectUser } from '../../api/generated/types.gen.js';
import { ChildTable, type ChildPage } from '../child-table.js';
import { registerObjectTab, type ObjectTabContext } from '../object-tabs.js';

const MODEL = 'ras.project';

/**
 * The API returns `results` and `count` as required fields, but only once the response is there.
 * A tab renders while its request is in flight, so give the table an empty page rather than
 * letting `undefined` reach it.
 */
function page<T>(data: { count: number; results: T[] } | undefined): ChildPage<T> {
  return data ?? { count: 0, results: [] };
}

function UsersTab({ object }: ObjectTabContext<{ id: number }>) {
  return (
    <ChildTable<ProjectUser>
      model="ras.projectuser"
      queryKey={['ras.projectuser', 'for-project', object.id]}
      // `ProjectUserTabView` hides the project column and shows the date the user was added; the
      // project is the page the table is on, and when it was joined is the reason to look.
      hideColumns={['project']}
      showColumns={['created']}
      emptyText="No users have been added to this project."
      fetchPage={async ({ limit, offset, ordering }) => {
        const { data } = await rasProjectUsersList({
          query: { project_id: object.id, limit, offset, ordering },
        });
        return page(data);
      }}
    />
  );
}

function InvitesTab({ object }: ObjectTabContext<{ id: number }>) {
  return (
    <ChildTable<ProjectInvite>
      model="ras.projectinvite"
      queryKey={['ras.projectinvite', 'for-project', object.id]}
      hideColumns={['project']}
      showColumns={['status', 'created']}
      emptyText="This project has no pending invites."
      fetchPage={async ({ limit, offset, ordering }) => {
        const { data } = await rasProjectInvitesList({
          // `status=pending` matches `parent.invites.pending()` in `ProjectInviteTabView`: an
          // accepted or expired invite is history, and the tab's badge counts pending ones.
          query: { project_id: object.id, status: 'pending', limit, offset, ordering },
        });
        return page(data);
      }}
    />
  );
}

function AllocationsTab({ object }: ObjectTabContext<{ id: number }>) {
  return (
    <ChildTable<Allocation>
      model="ras.allocation"
      queryKey={['ras.allocation', 'for-project', object.id]}
      hideColumns={['project']}
      emptyText="This project has no allocations."
      fetchPage={async ({ limit, offset, ordering }) => {
        const { data } = await rasAllocationsList({
          query: { project_id: [object.id], limit, offset, ordering },
        });
        return page(data);
      }}
    />
  );
}

export function registerProjectTabs(): void {
  // Ids, labels and weights match the `ViewTab`s on the Django views they replace, so each React
  // tab takes over its Python counterpart in place rather than appearing beside it.
  registerObjectTab<{ id: number }>({
    id: 'users',
    model: MODEL,
    label: 'Users',
    weight: 100,
    component: UsersTab,
  });
  registerObjectTab<{ id: number }>({
    id: 'invites',
    model: MODEL,
    label: 'Invites',
    weight: 150,
    component: InvitesTab,
  });
  registerObjectTab<{ id: number }>({
    id: 'allocations',
    model: MODEL,
    label: 'Allocations',
    weight: 200,
    component: AllocationsTab,
  });
}
