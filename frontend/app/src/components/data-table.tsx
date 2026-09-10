// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
  columnVisibilityFeature,
  createColumnHelper,
  createCoreRowModel,
  rowSortingFeature,
  useTable,
  type RowData,
  type TableOptions,
} from '@tanstack/react-table';
import { Button, Skeleton, cn } from '@coldfront/ui';
import type { ReactNode } from 'react';

/**
 * The feature set every ColdFront table registers.
 *
 * v9 makes features opt-in, which suits a server-driven table: the row model is core-only, and
 * sorting is registered for its column API and header state, not to sort anything locally.
 */
export const TABLE_FEATURES = {
  rowSortingFeature,
  columnVisibilityFeature,
  coreRowModel: createCoreRowModel(),
} as const;

export type TableFeatures = typeof TABLE_FEATURES;

/**
 * Derived from the library's own options rather than spelled out, so the column type cannot
 * drift from what `useTable` accepts.
 */
export type TableColumns<T extends RowData> = TableOptions<TableFeatures, T>['columns'];

export interface SortState {
  id: string;
  desc: boolean;
}

export interface DataTableProps<T extends RowData> {
  columns: TableColumns<T>;
  rows: T[];
  isPending: boolean;
  emptyText: string;
  sorting: SortState[];
  onSortingChange: (sorting: SortState[]) => void;
  /** Total rows matching the query, which is larger than the page for a server-paginated table. */
  totalCount: number;
  pageSize: number;
  pageIndex: number;
  onPageChange: (pageIndex: number) => void;
}

export function createTableColumnHelper<T extends RowData>() {
  return createColumnHelper<TableFeatures, T>();
}

/**
 * A server-driven table.
 *
 * Sorting, filtering and paging all happen in the API -- against the same queryset the Django
 * table uses, with the same object-level restrictions -- so the client-side row models are
 * deliberately not registered. Sorting a single page locally would silently disagree with the
 * row count displayed beside it.
 */
export function DataTable<T extends RowData>({
  columns,
  rows,
  isPending,
  emptyText,
  sorting,
  onSortingChange,
  totalCount,
  pageSize,
  pageIndex,
  onPageChange,
}: DataTableProps<T>) {
  const table = useTable({
    features: TABLE_FEATURES,
    columns,
    data: rows,
    // Sorting is server-side; the feature is registered for its column and header API, not to
    // reorder rows. Pagination and filtering are not registered at all -- the API owns both, and
    // a local page-only version of either would quietly contradict the row count beside it.
    manualSorting: true,
    state: { sorting },
    onSortingChange: (updater) => {
      onSortingChange(typeof updater === 'function' ? updater(sorting) : updater);
    },
  });

  const columnCount = columns.length;
  const firstRow = totalCount === 0 ? 0 : pageIndex * pageSize + 1;
  const lastRow = Math.min((pageIndex + 1) * pageSize, totalCount);
  const lastPage = Math.max(0, Math.ceil(totalCount / pageSize) - 1);

  return (
    <div className="flex flex-col gap-3">
      {/* Wide tables scroll inside their own container so the page never scrolls sideways. */}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-muted/50">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const label: ReactNode = <table.FlexRender header={header} />;
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 text-left font-medium text-muted-foreground"
                      aria-sort={
                        sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'
                      }
                    >
                      {header.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={() => header.column.toggleSorting()}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          {label}
                          <span
                            aria-hidden
                            className={cn('text-xs', sorted === false && 'opacity-30')}
                          >
                            {sorted === 'desc' ? '▼' : '▲'}
                          </span>
                        </button>
                      ) : (
                        label
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {isPending ? (
              Array.from({ length: 5 }, (_, index) => (
                <tr key={index} className="border-t border-border">
                  {Array.from({ length: columnCount }, (__, cell) => (
                    <td key={cell} className="px-3 py-2">
                      <Skeleton className="h-4 w-full" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className="px-3 py-8 text-center text-muted-foreground">
                  {emptyText}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="border-t border-border hover:bg-muted/40">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-2 align-middle">
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span>{totalCount === 0 ? 'No results' : `${firstRow}–${lastRow} of ${totalCount}`}</span>
        <div className="flex-1" />
        <Button
          variant="outline"
          size="sm"
          disabled={pageIndex === 0 || isPending}
          onClick={() => onPageChange(pageIndex - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={pageIndex >= lastPage || isPending}
          onClick={() => onPageChange(pageIndex + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
