// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { createRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';

import { projectListQuery } from '../api/queries.js';
import { ObjectListPage, listQueryParams, type ObjectListSearch } from '../features/object-list.js';
import { Route as rootRoute } from './root.js';

const MODEL = 'ras.project';

function ProjectList() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const list = useQuery(projectListQuery(listQueryParams(search)));

  return (
    <ObjectListPage
      model={MODEL}
      title="Projects"
      search={search}
      onSearchChange={(next) => void navigate({ search: (previous) => ({ ...previous, ...next }) })}
      list={list}
    />
  );
}

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ras/projects',
  component: ProjectList,
  validateSearch: (search: Record<string, unknown>): ObjectListSearch => ({
    page: Number(search.page ?? 0) || 0,
    sort: typeof search.sort === 'string' ? search.sort : '',
    q: typeof search.q === 'string' ? search.q : '',
  }),
});
