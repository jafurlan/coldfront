// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { createRoute, useNavigate } from '@tanstack/react-router';

import { ObjectForm } from '../features/forms/object-form.js';
import { Route as rootRoute } from './root.js';

const MODEL = 'ras.project';

function ProjectCreate() {
  const navigate = useNavigate();

  return (
    <ObjectForm
      model={MODEL}
      title="Add a project"
      submitLabel="Create project"
      onSaved={(object) =>
        void navigate({ to: '/ras/projects/$id', params: { id: String(object.id) } })
      }
      onCancel={() => void navigate({ to: '/ras/projects' })}
    />
  );
}

function ProjectEdit() {
  const { id } = editRoute.useParams();
  const navigate = useNavigate();

  return (
    <ObjectForm
      model={MODEL}
      objectId={Number(id)}
      title="Edit project"
      submitLabel="Save changes"
      onSaved={() => void navigate({ to: '/ras/projects/$id', params: { id } })}
      onCancel={() => void navigate({ to: '/ras/projects/$id', params: { id } })}
    />
  );
}

export const createRouteDefinition = createRoute({
  getParentRoute: () => rootRoute,
  // Mirrors the Django path (`/ras/projects/add/`) under /app, minus the trailing slash, the way
  // every other ported route does -- which is what makes the final cutover a prefix change.
  path: '/ras/projects/add',
  component: ProjectCreate,
});

export const editRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ras/projects/$id/edit',
  component: ProjectEdit,
});
