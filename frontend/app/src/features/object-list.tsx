// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Alert, AlertDescription, AlertTitle, Badge, Button, ErrorBoundary } from '@coldfront/ui';
import { useMemo } from 'react';
import type { RowData } from '@tanstack/react-table';
import type { UseQueryResult } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';

import { Link } from '@tanstack/react-router';

import { modelMetaQuery, type MetaModel } from '../api/queries.js';
import { addPath } from './navigation/routes.js';
import type { ModelColumnMeta, ModelMeta } from '../api/types.js';
import { DataTable, createTableColumnHelper, type SortState } from '../components/data-table.js';
import { renderCell } from './cells.js';
import { getPluginColumns } from '../plugins/registry.js';
import { Slot } from '../plugins/slots.js';

export const PAGE_SIZE = 50;

/**
 * All optional, so a link into a list does not have to spell out its state. Each route's validator
 * still fills every value, so reads inside the page are total.
 */
export interface ObjectListSearch {
  page?: number;
  sort?: string;
  q?: string;
}

/** Turn TanStack's sorting state into the API's `?ordering=` term, and back. */
export function sortingToOrdering(sorting: SortState[]): string {
  const [first] = sorting;
  if (first === undefined) {
    return '';
  }
  return first.desc ? `-${first.id}` : first.id;
}

export function orderingToSorting(ordering: string): SortState[] {
  if (!ordering) {
    return [];
  }
  return ordering.startsWith('-')
    ? [{ id: ordering.slice(1), desc: true }]
    : [{ id: ordering, desc: false }];
}

/** The query params a list route turns its search state into. */
export function listQueryParams(search: ObjectListSearch) {
  return {
    limit: PAGE_SIZE,
    offset: (search.page ?? 0) * PAGE_SIZE,
    ordering: search.sort || undefined,
    q: search.q || undefined,
  };
}

interface ListResult<T> {
  count: number;
  results: T[];
}

export interface ObjectListPageProps<T extends RowData> {
  model: MetaModel;
  search: ObjectListSearch;
  /** Merged into the current search, the way each route's own `navigate` expects it. */
  onSearchChange: (next: ObjectListSearch) => void;
  list: UseQueryResult<ListResult<T> | undefined>;
  /** Fallback heading and empty text before `meta` resolves. */
  title: string;
}

/**
 * A model's list page: heading, search, table, paging.
 *
 * Everything here is driven by the model's `meta` -- which columns exist, which are shown, which
 * can be sorted, what the model is called, what this user may do with it -- so a second model
 * needs a route and a set of cell renderers, not a second copy of this page. That is the same
 * bargain `coldfront.views.generic` makes on the Django side, and the reason 354
 * `register_model_view` calls are mostly the same eight views.
 */
export function ObjectListPage<T extends RowData>({
  model,
  search,
  onSearchChange,
  list,
  title,
}: ObjectListPageProps<T>) {
  const meta = useQuery(modelMetaQuery(model));

  const visibleColumns: ModelColumnMeta[] = useMemo(
    () => (meta.data?.columns ?? []).filter((column) => column.default),
    [meta.data],
  );

  const columns = useMemo(() => buildColumns<T>(model, visibleColumns), [model, visibleColumns]);

  const page = search.page ?? 0;
  const query = search.q ?? '';
  const sorting = orderingToSorting(search.sort ?? '');

  if (meta.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not load {title.toLowerCase()}</AlertTitle>
        <AlertDescription>{meta.error.message}</AlertDescription>
      </Alert>
    );
  }

  const plural = meta.data?.verbose_name_plural ?? title;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-2xl font-semibold capitalize tracking-tight">{plural}</h1>
          {list.data !== undefined && (
            <p className="text-sm text-muted-foreground">{list.data.count} total</p>
          )}
        </div>
        <div className="flex-1" />
        <Slot name="object.list.actions" model={model} />
        <AddButton model={model} meta={meta.data} />
      </div>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get('q');
          onSearchChange({ q: typeof value === 'string' ? value : '', page: 0 });
        }}
      >
        <input
          name="q"
          // Keyed on the committed term so that clearing the search, or arriving from a link that
          // carries one, resets the field the user is looking at.
          key={query}
          defaultValue={query}
          placeholder={`Search ${plural.toLowerCase()}`}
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
            onClick={() => onSearchChange({ q: '', page: 0 })}
          >
            Clear
          </Button>
        )}
      </form>

      {list.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load {plural.toLowerCase()}</AlertTitle>
          <AlertDescription>{list.error.message}</AlertDescription>
        </Alert>
      ) : (
        <DataTable
          columns={columns}
          rows={list.data?.results ?? []}
          sorting={sorting}
          onSortingChange={(next) => onSearchChange({ sort: sortingToOrdering(next), page: 0 })}
          isPending={meta.isPending || list.isPending}
          emptyText={`No ${plural.toLowerCase()} found`}
          totalCount={list.data?.count ?? 0}
          pageSize={PAGE_SIZE}
          pageIndex={page}
          onPageChange={(next) => onSearchChange({ page: next })}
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

/** Add still goes to the Django form; the form-schema work that replaces it is a later stage. */
function AddButton({ model, meta }: { model: string; meta: ModelMeta | undefined }) {
  const addAction = meta?.actions.find((action) => action.name === 'add');
  if (addAction?.permitted !== true) {
    return null;
  }

  // In-app once the model's form page has landed; until then the classic page, which is still the
  // only way to create most models.
  const inApp = addPath(model);
  if (inApp !== null) {
    return (
      <Button asChild size="sm">
        <Link to={inApp}>{addAction.label}</Link>
      </Button>
    );
  }

  if (meta?.legacy_list_url == null) {
    return null;
  }
  return (
    <Button asChild size="sm">
      <a href={`${meta.legacy_list_url}add/`}>{addAction.label}</a>
    </Button>
  );
}

/**
 * The table's columns: the model's own, then any a plugin contributed.
 *
 * Shared with the child tables on detail pages, so a model's table reads the same wherever it
 * appears -- including the plugin columns, which a plugin registers per model rather than per
 * page and would otherwise be missing from every table but the list.
 */
export function buildColumns<T extends RowData>(
  model: string,
  visibleColumns: readonly ModelColumnMeta[],
) {
  const columnHelper = createTableColumnHelper<T>();
  return [
    ...visibleColumns.map((column) =>
      columnHelper.display({
        id: column.id,
        header: column.label,
        // The API decides what can be sorted; a column it cannot order by gets no control.
        enableSorting: column.ordering !== null,
        cell: ({ row }) => renderCell(model, column.id, row.original),
      }),
    ),
    // Plugin columns come last and are never sortable: the ordering terms the API accepts come
    // from the model's own fields, and a control that silently does nothing is worse than none.
    ...getPluginColumns(model).map((column) => {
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
  ];
}
