// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The allocation forms, including the one the whole form layer was built for.
 *
 * `request` is a different registered view from `add`, with its own form: `justification` is
 * required, the status fields are gone, and choosing a resource brings its extensions' fields into
 * existence. Naming the view is all it takes -- the route knows nothing about extensions, and the
 * page it renders is the same `ObjectForm` as everything else.
 */

import { createRoute, useNavigate } from '@tanstack/react-router';

import { ObjectForm } from '../features/forms/object-form.js';
import { Route as rootRoute } from './root.js';

const MODEL = 'ras.allocation';

function toDetail(navigate: ReturnType<typeof useNavigate>, id: string) {
  void navigate({ to: '/ras/allocations/$id', params: { id } });
}

function AllocationCreate() {
  const navigate = useNavigate();

  return (
    <ObjectForm
      model={MODEL}
      title="Add an allocation"
      submitLabel="Create allocation"
      onSaved={(object) => toDetail(navigate, String(object.id))}
      onCancel={() => void navigate({ to: '/ras/allocations' })}
    />
  );
}

function AllocationRequest() {
  const navigate = useNavigate();

  return (
    <ObjectForm
      model={MODEL}
      view="request"
      title="Request an allocation"
      submitLabel="Submit request"
      onSaved={(object) => toDetail(navigate, String(object.id))}
      onCancel={() => void navigate({ to: '/ras/allocations' })}
    />
  );
}

function AllocationEdit() {
  const { id } = editRoute.useParams();
  const navigate = useNavigate();

  return (
    <ObjectForm
      model={MODEL}
      objectId={Number(id)}
      title="Edit allocation"
      submitLabel="Save changes"
      onSaved={() => toDetail(navigate, id)}
      onCancel={() => toDetail(navigate, id)}
    />
  );
}

export const addRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ras/allocations/add',
  component: AllocationCreate,
});

export const requestRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ras/allocations/request',
  component: AllocationRequest,
});

export const editRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ras/allocations/$id/edit',
  component: AllocationEdit,
});
