// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Alert, AlertDescription, AlertTitle } from '@coldfront/ui';
import { useQuery } from '@tanstack/react-query';
import type { RowData } from '@tanstack/react-table';
import { useMemo, useState } from 'react';

import { modelMetaQuery, type MetaModel } from '../api/queries.js';
import { ApiError } from '../lib/api.js';
import type { ModelColumnMeta } from '../api/types.js';
import { DataTable, type SortState } from '../components/data-table.js';
import { buildColumns, sortingToOrdering } from './object-list.js';

const CHILD_PAGE_SIZE = 25;

export interface ChildPage<T> {
  count: number;
  results: T[];
}

export interface ChildTableProps<T extends RowData> {
  /** The *child* model, whose columns and labels drive the table. */
  model: MetaModel;
  /** Identifies the parent and any fixed filter; page and ordering are appended. */
  queryKey: readonly unknown[];
  fetchPage: (params: {
    limit: number;
    offset: number;
    ordering: string | undefined;
  }) => Promise<ChildPage<T>>;
  emptyText: string;
  /**
   * Columns to drop and to force on, mirroring the `table.columns.hide()` / `.show()` calls the
   * Django `ObjectChildrenView`s make. Inside a parent's page the column naming that parent is
   * the same value on every row, so it is worth the space it takes back.
   */
  hideColumns?: readonly string[];
  showColumns?: readonly string[];
}

/**
 * One model's rows, listed inside another model's detail page.
 *
 * The React counterpart of `generic.ObjectChildrenView`: the child model's own `meta` supplies the
 * columns and the child model's registered cells render them, so a child table and that model's
 * list page cannot drift apart.
 *
 * Paging and sorting live in component state rather than the URL. A detail page's search params
 * belong to the object, and pushing a tab's paging into them would make the browser's Back button
 * walk through table pages before leaving the object -- the tab itself is already in the path, so
 * the tab is what stays linkable.
 */
export function ChildTable<T extends RowData>({
  model,
  queryKey,
  fetchPage,
  emptyText,
  hideColumns = [],
  showColumns = [],
}: ChildTableProps<T>) {
  const [page, setPage] = useState(0);
  const [sorting, setSorting] = useState<SortState[]>([]);
  const ordering = sortingToOrdering(sorting);

  const meta = useQuery(modelMetaQuery(model));

  const list = useQuery({
    queryKey: [...queryKey, { page, ordering }],
    queryFn: () =>
      fetchPage({
        limit: CHILD_PAGE_SIZE,
        offset: page * CHILD_PAGE_SIZE,
        ordering: ordering || undefined,
      }),
  });

  // Compared by content, not identity: both lists are array literals at every call site, so a
  // fresh array arrives on each render and an identity comparison would never hit the memo.
  const hidden = hideColumns.join();
  const shown = showColumns.join();

  const visibleColumns: ModelColumnMeta[] = useMemo(() => {
    const drop = new Set(hidden.split(','));
    const add = new Set(shown.split(','));
    return (meta.data?.columns ?? []).filter(
      (column) => !drop.has(column.id) && (column.default || add.has(column.id)),
    );
  }, [meta.data, hidden, shown]);

  const columns = useMemo(() => buildColumns<T>(model, visibleColumns), [model, visibleColumns]);

  if (list.isError) {
    // A tab's own permission gates whether the tab appears -- `ProjectUserTabView` asks for
    // `ras.view_project`, not `ras.view_projectuser` -- so a user can reach a tab whose contents
    // they may not list. The Django view renders an empty table there, because its queryset is
    // restricted rather than refused. Say the same thing rather than showing a failure.
    if (list.error instanceof ApiError && list.error.status === 403) {
      return (
        <p className="text-sm text-muted-foreground">You do not have permission to view these.</p>
      );
    }
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not load this tab</AlertTitle>
        <AlertDescription>{list.error.message}</AlertDescription>
      </Alert>
    );
  }

  return (
    <DataTable
      columns={columns}
      rows={list.data?.results ?? []}
      sorting={sorting}
      onSortingChange={(next) => {
        setSorting(next);
        setPage(0);
      }}
      isPending={meta.isPending || list.isPending}
      emptyText={emptyText}
      totalCount={list.data?.count ?? 0}
      pageSize={CHILD_PAGE_SIZE}
      pageIndex={page}
      onPageChange={setPage}
    />
  );
}
