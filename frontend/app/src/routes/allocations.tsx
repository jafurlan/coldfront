// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { createRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Alert, AlertDescription, AlertTitle, Badge, Button, ErrorBoundary } from '@coldfront/ui';
import { useMemo } from 'react';

import { allocationListQuery, modelMetaQuery } from '../api/queries.js';
import type { Allocation } from '../api/generated/types.gen.js';
import type { ModelColumnMeta } from '../api/types.js';
import { DataTable, createTableColumnHelper, type SortState } from '../components/data-table.js';
import { renderCell } from '../features/allocations/columns.js';
import { getPluginColumns } from '../plugins/registry.js';
import { Slot } from '../plugins/slots.js';
import { Route as rootRoute } from './root.js';

const PAGE_SIZE = 50;

const MODEL = 'ras.allocation';

/**
 * All optional, so a link into the list does not have to spell out its state. The validator still
 * fills every value, so reads inside the page are total.
 */
export interface AllocationSearch {
  page?: number;
  sort?: string;
  q?: string;
}

const columnHelper = createTableColumnHelper<Allocation>();

/** Turn TanStack's sorting state into the API's `?ordering=` term, and back. */
function sortingToOrdering(sorting: SortState[]): string | undefined {
  const [first] = sorting;
  if (first === undefined) {
    return undefined;
  }
  return first.desc ? `-${first.id}` : first.id;
}

function orderingToSorting(ordering: string): SortState[] {
  if (!ordering) {
    return [];
  }
  return ordering.startsWith('-')
    ? [{ id: ordering.slice(1), desc: true }]
    : [{ id: ordering, desc: false }];
}

function AllocationList() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const meta = useQuery(modelMetaQuery('ras.allocation'));

  const visibleColumns: ModelColumnMeta[] = useMemo(
    () => (meta.data?.columns ?? []).filter((column) => column.default),
    [meta.data],
  );

  const page = search.page ?? 0;
  const query = search.q ?? '';
  const sorting = orderingToSorting(search.sort ?? '');

  const list = useQuery({
    ...allocationListQuery({
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      ordering: search.sort || undefined,
      q: query || undefined,
      include: 'permitted_actions',
    }),
    enabled: meta.isSuccess,
  });

  const columns = useMemo(
    () => [
      ...visibleColumns.map((column) =>
        columnHelper.display({
          id: column.id,
          header: column.label,
          // The API decides what can be sorted; a column it cannot order by gets no control.
          enableSorting: column.ordering !== null,
          cell: ({ row }) => renderCell(column.id, row.original),
        }),
      ),
      // Plugin columns come last and are never sortable: the ordering terms the API accepts come
      // from the model's own fields, and a control that silently does nothing is worse than none.
      ...getPluginColumns(MODEL).map((column) => {
        const Cell = column.cell;
        return columnHelper.display({
          id: column.id,
          header: column.header,
          enableSorting: false,
          cell: ({ row }) =>
            Cell === undefined ? null : (
              <ErrorBoundary label={`${column.source} column`} fallback={() => null}>
                <Cell row={row.original} />
              </ErrorBoundary>
            ),
        });
      }),
    ],
    [visibleColumns],
  );

  if (meta.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not load allocations</AlertTitle>
        <AlertDescription>{meta.error.message}</AlertDescription>
      </Alert>
    );
  }

  const addAction = meta.data?.actions.find((action) => action.name === 'add');

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-2xl font-semibold capitalize tracking-tight">
            {meta.data?.verbose_name_plural ?? 'Allocations'}
          </h1>
          {list.data !== undefined && (
            <p className="text-sm text-muted-foreground">{list.data.count} total</p>
          )}
        </div>
        <div className="flex-1" />
        <Slot name="object.list.actions" model={MODEL} />
        {/* Add still goes to the Django form; the form-schema work that replaces it is a later stage. */}
        {addAction?.permitted === true && meta.data?.legacy_list_url != null && (
          <Button asChild size="sm">
            <a href={`${meta.data.legacy_list_url}add/`}>{addAction.label}</a>
          </Button>
        )}
      </div>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get('q');
          void navigate({
            search: (previous) => ({
              ...previous,
              q: typeof value === 'string' ? value : '',
              page: 0,
            }),
          });
        }}
      >
        <input
          name="q"
          defaultValue={query}
          placeholder="Search allocations"
          className="h-9 w-full max-w-sm rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" variant="secondary" size="sm">
          Search
        </Button>
        {query !== '' && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              void navigate({ search: (previous) => ({ ...previous, q: '', page: 0 }) })
            }
          >
            Clear
          </Button>
        )}
      </form>

      {list.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load allocations</AlertTitle>
          <AlertDescription>{list.error.message}</AlertDescription>
        </Alert>
      ) : (
        <DataTable
          columns={columns}
          rows={list.data?.results ?? []}
          sorting={sorting}
          onSortingChange={(next) =>
            void navigate({
              search: (previous) => ({ ...previous, sort: sortingToOrdering(next) ?? '', page: 0 }),
            })
          }
          isPending={meta.isPending || list.isPending}
          emptyText={`No ${meta.data?.verbose_name_plural ?? 'allocations'} found`}
          totalCount={list.data?.count ?? 0}
          pageSize={PAGE_SIZE}
          pageIndex={page}
          onPageChange={(page) => void navigate({ search: (previous) => ({ ...previous, page }) })}
        />
      )}

      {meta.data !== undefined && (
        <p className="text-xs text-muted-foreground">
          Columns, actions and tabs on this page come from{' '}
          <Badge variant="outline">{meta.data.model}</Badge> metadata, not from anything written
          here.
        </p>
      )}
    </div>
  );
}

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ras/allocations',
  component: AllocationList,
  validateSearch: (search: Record<string, unknown>): AllocationSearch => ({
    page: Number(search.page ?? 0) || 0,
    sort: typeof search.sort === 'string' ? search.sort : '',
    q: typeof search.q === 'string' ? search.q : '',
  }),
});
