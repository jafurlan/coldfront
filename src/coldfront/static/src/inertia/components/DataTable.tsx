// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, router } from '@inertiajs/react';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type OnChangeFn,
  type RowSelectionState,
  type SortingState,
  type Table as TableInstance,
  type VisibilityState,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  SlidersHorizontal,
} from 'lucide-react';
import { Cell, statusColor } from './Cell';
import { cn } from '../lib/utils';
import { Button } from '../ui/shadcn/button';
import { Checkbox } from '../ui/shadcn/checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '../ui/shadcn/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/shadcn/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/shadcn/table';
import type { ActionProps, CellProps, RowProps, TableProps } from '../types';

/**
 * Navigate to the same page with one query parameter changed.
 *
 * Sorting, paging and page size are all server state -- the ordering a user picks is saved as a
 * preference in `BaseTable.configure()`. So each is a partial reload asking only for `table`,
 * which is the same number of round trips as the HTMX swaps this replaces, but returns data
 * rather than a rendered component.
 */
function csrfToken(): string {
  return document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/)?.[1] ?? '';
}

function reload(
  param: string,
  value: string | number,
  options: {
    reset?: string[];
    onStart?: () => void;
    onFinish?: () => void;
  } = {}
) {
  const params = new URLSearchParams(window.location.search);
  params.set(param, String(value));
  options.reset?.forEach((name) => params.delete(name));
  router.get(`${window.location.pathname}?${params.toString()}`, undefined, {
    only: ['table'],
    preserveState: true,
    preserveScroll: true,
    onStart: options.onStart,
    onFinish: options.onFinish,
  });
}

/**
 * django-tables2 orders by a list of field names with `-` marking descending; TanStack uses
 * `{id, desc}` objects. Neither side changes -- this is the whole of the impedance mismatch.
 */
function toSortingState(ordering: string[]): SortingState {
  return ordering.map((name) => ({
    id: name.replace(/^-/, ''),
    desc: name.startsWith('-'),
  }));
}

function SortIcon({ direction }: { direction: 'asc' | 'desc' | null }) {
  const className = 'ml-1.5 size-3 shrink-0';
  if (direction === 'asc') return <ArrowUp className={className} />;
  if (direction === 'desc') return <ArrowDown className={className} />;
  // Only visible once the header is hovered or focused: an unsorted column advertising that it
  // could be sorted, on every column, is nine icons competing with the column names.
  return (
    <ChevronsUpDown
      className={cn(
        className,
        'text-muted-foreground/70 opacity-0 transition-opacity group-hover/sort:opacity-100 group-focus-visible/sort:opacity-100'
      )}
    />
  );
}

function Paginator({
  table,
  onNavigate,
}: {
  table: TableProps;
  onNavigate: { onStart: () => void; onFinish: () => void };
}) {
  const page = table.pagination;
  if (!page) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-3 py-2">
      <div className="text-muted-foreground flex items-center gap-2 text-xs">
        <span>Rows per page</span>
        <Select
          value={String(page.per_page)}
          onValueChange={(value) =>
            // Changing the page size invalidates the current page number.
            reload(table.params.per_page, value, {
              reset: [table.params.page],
              ...onNavigate,
            })
          }
        >
          <SelectTrigger
            size="sm"
            className="h-7 w-16"
            aria-label="Rows per page"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {page.page_lengths.map((length) => (
              <SelectItem key={length} value={String(length)}>
                {length}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="sm"
          className="size-7 p-0"
          disabled={!page.has_previous}
          onClick={() => reload(table.params.page, page.page - 1, onNavigate)}
          aria-label="Previous page"
        >
          <ChevronLeft className="size-4" />
        </Button>

        {page.smart_pages.map((number, index) =>
          number === null ? (
            <span
              key={`gap-${index}`}
              className="text-muted-foreground/60 px-1 text-xs"
            >
              &hellip;
            </span>
          ) : (
            <Button
              key={number}
              variant="ghost"
              size="sm"
              aria-current={number === page.page ? 'page' : undefined}
              className={cn(
                'size-7 p-0 text-xs tabular-nums',
                number === page.page &&
                  'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground'
              )}
              onClick={() => reload(table.params.page, number, onNavigate)}
            >
              {number}
            </Button>
          )
        )}

        <Button
          variant="ghost"
          size="sm"
          className="size-7 p-0"
          disabled={!page.has_next}
          onClick={() => reload(table.params.page, page.page + 1, onNavigate)}
          aria-label="Next page"
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}

/**
 * Post a bulk action the way the Django list form posts it.
 *
 * This is a native form submission rather than an Inertia visit, and that is deliberate. The
 * bulk views are still Django template views -- explicitly out of scope for this port -- so they
 * answer with a full HTML page, which Inertia's client refuses ("All Inertia requests must
 * receive a valid Inertia response"). A real form post gives the browser the full-page
 * navigation those views already expect, which is why selection needed no server change at all:
 * this sends exactly the request the Bootstrap UI sends.
 */
function submitBulkAction(
  action: ActionProps,
  pks: string[],
  allMatching: boolean
) {
  const returnUrl =
    action.return_url ?? `${window.location.pathname}${window.location.search}`;
  // ObjectAction.get_url_params() builds this same pair: the page's current query string plus
  // return_url. The filters have to ride along, because BulkDeleteView re-applies the filterset
  // to request.GET when `_all` is set -- dropping them would silently widen "select all 42
  // matching" into "every object of this type".
  const params = new URLSearchParams(window.location.search);
  params.set('return_url', returnUrl);

  const form = document.createElement('form');
  form.method = 'post';
  form.action = `${action.url}?${params.toString()}`;
  form.hidden = true;

  const field = (name: string, value: string) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  };

  field('csrfmiddlewaretoken', csrfToken());
  field('return_url', returnUrl);
  if (allMatching) {
    field('_all', 'on');
  } else {
    pks.forEach((pk) => field('pk', pk));
  }

  document.body.appendChild(form);
  form.submit();
}

/**
 * What the toolbar strip becomes once rows are selected.
 *
 * The bulk buttons live here rather than sitting permanently disabled above the table: an action
 * you cannot take yet is better absent than greyed out, and appearing on selection is what tells
 * you the checkboxes were for something. Nothing about the table moves when it swaps in.
 */
function SelectionBar({
  table,
  actions,
  pks,
  allMatching,
  onSelectAllMatching,
  onClear,
}: {
  table: TableProps;
  actions: ActionProps[];
  pks: string[];
  allMatching: boolean;
  onSelectAllMatching: () => void;
  onClear: () => void;
}) {
  const total = table.pagination?.count ?? pks.length;
  const count = allMatching ? total : pks.length;
  // Offered only once the visible page is fully ticked and there is more to reach -- the same
  // condition the Django template puts on its select-all box.
  const canSelectAll =
    !allMatching &&
    (table.pagination?.num_pages ?? 1) > 1 &&
    pks.length === table.rows.length;

  return (
    <>
      <span className="text-xs font-medium tabular-nums">
        {count.toLocaleString()} selected
      </span>
      {canSelectAll ? (
        <Button
          variant="link"
          size="sm"
          className="text-primary h-7 px-1 text-xs"
          onClick={onSelectAllMatching}
        >
          Select all {total.toLocaleString()} matching
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground h-7 px-2 text-xs"
        onClick={onClear}
      >
        Clear
      </Button>

      <div className="ml-auto flex items-center gap-2">
        {actions.map((action) => (
          <Button
            key={action.name}
            size="sm"
            className="h-7"
            // Delete is the one bulk action that cannot be undone, so it is the one that looks
            // like it. The action name is the only signal the server sends about intent.
            variant={action.name.includes('delete') ? 'destructive' : 'outline'}
            onClick={() => submitBulkAction(action, pks, allMatching)}
          >
            {action.label}
          </Button>
        ))}
      </div>
    </>
  );
}

/**
 * Where a shift-click measures its range from.
 *
 * `anchor` is a row id rather than an index so it stays meaningful if the row model is
 * reordered, and `shiftHeld` exists because Radix's `onCheckedChange` reports the new checked
 * value but not the modifier keys -- `onClick` fires first and is the only place to read them.
 */
interface RangeSelection {
  anchor: { current: string | null };
  shiftHeld: { current: boolean };
}

/** The leading checkbox column. Kept out of `table.columns` -- it is chrome, not model data. */
function selectionColumn(range: RangeSelection): ColumnDef<RowProps> {
  return {
    id: '__select__',
    enableSorting: false,
    enableHiding: false,
    header: ({ table }: { table: TableInstance<RowProps> }) => (
      <Checkbox
        checked={
          table.getIsAllPageRowsSelected() ||
          (table.getIsSomePageRowsSelected() && 'indeterminate')
        }
        onCheckedChange={(value) => {
          table.toggleAllPageRowsSelected(Boolean(value));
          range.anchor.current = null;
        }}
        aria-label="Select all rows on this page"
      />
    ),
    cell: ({ row, table }) => (
      <Checkbox
        checked={row.getIsSelected()}
        disabled={!row.getCanSelect()}
        // Fires before onCheckedChange, and is the only place the modifier key is visible.
        // Keyboard activation raises a click too, with shiftKey false, so this stays correct.
        onClick={(event) => {
          range.shiftHeld.current = event.shiftKey;
        }}
        onCheckedChange={(value) => {
          const selected = Boolean(value);
          const rows = table.getRowModel().rows;
          const from = rows.findIndex(
            (candidate) => candidate.id === range.anchor.current
          );
          const to = rows.findIndex((candidate) => candidate.id === row.id);

          if (range.shiftHeld.current && from !== -1 && to !== -1) {
            // Apply the state the clicked box is moving to across the whole span, so a
            // shift-click can clear a range as readily as it can fill one -- the behaviour of
            // every file manager and mail client.
            const [start, end] = from < to ? [from, to] : [to, from];
            for (const candidate of rows.slice(start, end + 1)) {
              if (candidate.getCanSelect()) candidate.toggleSelected(selected);
            }
          } else {
            row.toggleSelected(selected);
          }

          // The row just clicked anchors the next range, so shift-clicks chain.
          range.anchor.current = row.id;
          range.shiftHeld.current = false;
        }}
        aria-label="Select row"
      />
    ),
  };
}

/** Cells that carry a magnitude, which is the test for right-aligning a whole column. */
function isQuantity(cell: CellProps): boolean {
  return cell.type === 'count' || cell.type === 'bytes';
}

function filled(cell: CellProps | undefined): cell is CellProps {
  return cell != null && cell.value != null && cell.value !== '';
}

/**
 * The object table, driven by TanStack Table in fully manual mode.
 *
 * Every model TanStack can own -- sorting, pagination, filtering, column visibility -- is turned
 * off here, because ColdFront already owns all of it on the server and persists it per user
 * (`BaseTable.configure()`). TanStack contributes its column/row model and the header and cell
 * rendering pipeline; the server stays the single source of truth for what the table shows.
 *
 * This required no change at all to `coldfront.inertia.tables.serialize_table`: the props it was
 * already emitting are exactly TanStack's manual-mode inputs.
 *
 * Visually it is one instrument rather than four stacked boxes: search, grid and paging share a
 * single bordered panel, because they are one thing an operator is doing -- finding a row.
 */
export function DataTable({
  table,
  toolbar,
  emptyAction,
  bulkActions = [],
}: {
  table: TableProps;
  /** Filter controls, rendered into the panel's header strip beside the column picker. */
  toolbar?: ReactNode;
  /** Offered when the table has no rows at all. An empty screen should suggest the next move. */
  emptyAction?: ReactNode;
  /**
   * The list's `multi` actions. Passing any of these is what turns on row selection: checkboxes
   * with nothing to feed are decoration, so a table whose model registers no bulk views has no
   * selection column at all.
   */
  bulkActions?: ActionProps[];
}) {
  const [loading, setLoading] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [allMatching, setAllMatching] = useState(false);
  const selectable = bulkActions.length > 0;
  const range: RangeSelection = {
    anchor: useRef<string | null>(null),
    shiftHeld: useRef(false),
  };

  const clearSelection = () => {
    setRowSelection({});
    setAllMatching(false);
    range.anchor.current = null;
  };

  const onNavigate = {
    onStart: () => {
      setLoading(true);
      // Partial reloads preserve component state, so a selection made on page 1 would otherwise
      // survive onto page 2 and keep counting rows nobody can see. The Django form drops the
      // selection on navigation for the same reason; "select all matching" is how you cross pages.
      clearSelection();
    },
    onFinish: () => setLoading(false),
  };

  const hasActions = table.rows.some(
    (row) => row.actions.length > 0 || row.extra_buttons_html
  );

  /*
   * Two things are read off the data rather than declared by the server.
   *
   * Alignment: a column whose every filled cell is a count or a byte size is right-aligned, so
   * that magnitudes line up on the decimal and can be compared by eye down the page. This is the
   * whole reason the cells set `tabular-nums`.
   *
   * State: the first column made entirely of workflow badges becomes the row's state, drawn as a
   * rule down the row's leading edge. Sort by that column and the table groups into visible
   * bands. Columns coloured from row data (ColoredLabelColumn's hex) are excluded -- see
   * `statusColor` -- because their colour names a kind, not a condition.
   */
  const { alignRight, stateColumn } = useMemo(() => {
    const alignRight = new Set<string>();
    let stateColumn: string | null = null;

    for (const column of table.columns) {
      const cells = table.rows
        .map((row) => row.cells[column.name])
        .filter(filled);
      if (!cells.length) continue;

      if (cells.every(isQuantity)) alignRight.add(column.name);
      if (
        stateColumn === null &&
        cells.every((cell) => cell.type === 'badge' && statusColor(cell.color))
      ) {
        stateColumn = column.name;
      }
    }
    return { alignRight, stateColumn };
  }, [table.columns, table.rows]);

  const columns = useMemo<ColumnDef<RowProps>[]>(() => {
    const defs: ColumnDef<RowProps>[] = table.columns.map((column) => ({
      id: column.name,
      accessorFn: (row) => row.cells[column.name]?.value,
      header: column.label,
      enableSorting: column.orderable,
      cell: ({ row }) => <Cell cell={row.original.cells[column.name]} />,
    }));

    if (selectable) defs.unshift(selectionColumn(range));

    if (hasActions) {
      // Row actions are permission-filtered server-side and arrive as data, so this column is
      // synthesized here rather than being a django-tables2 column.
      defs.push({
        id: 'actions',
        header: '',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex justify-end gap-0.5 whitespace-nowrap">
            {row.original.extra_buttons_html ? (
              <span
                dangerouslySetInnerHTML={{
                  __html: row.original.extra_buttons_html,
                }}
              />
            ) : null}
            {row.original.actions.map((action) => (
              <Button
                key={action.name}
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-foreground size-7 p-0"
                asChild
              >
                <Link
                  href={
                    action.return_url
                      ? `${action.url}?return_url=${encodeURIComponent(action.return_url)}`
                      : action.url
                  }
                  title={action.title}
                  aria-label={action.title}
                >
                  <i className={`fa-solid fa-${action.icon}`} />
                </Link>
              </Button>
            ))}
          </div>
        ),
      });
    }
    return defs;
  }, [table.columns, hasActions, selectable]);

  // Initialised from the server and pushed straight back to it. Holding these in local state
  // instead would silently diverge from the saved preference on the next full page load.
  const sorting = useMemo(
    () => toSortingState(table.ordering),
    [table.ordering]
  );

  // Every toggleable column, in the order the picker should list them.
  const allColumns = useMemo(
    () => [...table.selected_columns, ...table.available_columns],
    [table.selected_columns, table.available_columns]
  );
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    () =>
      Object.fromEntries(
        allColumns.map((column) => [
          column.name,
          table.selected_columns.some(
            (selected) => selected.name === column.name
          ),
        ])
      )
  );

  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const next = typeof updater === 'function' ? updater(sorting) : updater;
    const first = next[0];
    // No sort left means "clear the saved preference", which the server reads as an empty value.
    reload(
      table.params.order_by,
      first ? `${first.desc ? '-' : ''}${first.id}` : '',
      { reset: [table.params.page], ...onNavigate }
    );
  };

  const instance = useReactTable({
    data: table.rows,
    columns,
    getRowId: (row, index) => String(row.pk ?? index),
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    manualFiltering: true,
    rowCount: table.pagination?.count,
    pageCount: table.pagination?.num_pages,
    // A row with no pk is a placeholder standing in for a real object, and there is nothing to
    // post for it. getRowId falls back to the index for those, so they must not be selectable.
    enableRowSelection: (row) => row.original.pk != null,
    state: { sorting, columnVisibility, rowSelection },
    onSortingChange,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
  });

  const rows = instance.getRowModel().rows;
  const selectedPks = instance
    .getSelectedRowModel()
    .rows.map((row) => String(row.original.pk));

  return (
    <div className="bg-card rounded-lg border">
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        {selectedPks.length > 0 ? (
          <SelectionBar
            table={table}
            actions={bulkActions}
            pks={selectedPks}
            allMatching={allMatching}
            onSelectAllMatching={() => setAllMatching(true)}
            onClear={clearSelection}
          />
        ) : (
          <>
            {toolbar}
            <div className="ml-auto flex items-center gap-2">
              {table.pagination ? (
                <span className="text-muted-foreground text-xs tabular-nums">
                  {table.pagination.count.toLocaleString()}{' '}
                  {table.pagination.count === 1 ? 'row' : 'rows'}
                </span>
              ) : null}
              <ColumnPicker
                table={table}
                columns={allColumns}
                visibility={columnVisibility}
                onChange={setColumnVisibility}
              />
            </div>
          </>
        )}
      </div>

      <div
        className="overflow-x-auto"
        // A partial reload replaces the rows under the cursor with no other signal that anything
        // happened. Dimming for the duration is the smallest honest answer to "did my click land".
        aria-busy={loading}
        style={{ opacity: loading ? 0.55 : 1, transition: 'opacity 120ms' }}
      >
        <Table>
          <TableHeader>
            {instance.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
                {group.headers.map((header) => {
                  const column = table.columns.find(
                    (candidate) => candidate.name === header.column.id
                  );
                  return (
                    <TableHead
                      key={header.id}
                      className={cn(
                        'text-muted-foreground h-9 font-medium',
                        header.column.id === '__select__' && 'w-8 pr-0',
                        alignRight.has(header.column.id) && 'text-right'
                      )}
                    >
                      {column?.orderable ? (
                        <button
                          type="button"
                          className={cn(
                            'group/sort hover:text-foreground -mx-1 flex items-center rounded-sm px-1 font-medium transition-colors',
                            alignRight.has(header.column.id) && 'ml-auto'
                          )}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                          <SortIcon direction={column.direction} />
                        </button>
                      ) : (
                        flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={instance.getVisibleFlatColumns().length}
                  className="h-32 text-center"
                >
                  <p className="text-muted-foreground">{table.empty_text}</p>
                  {emptyAction ? (
                    <div className="mt-3 flex justify-center">
                      {emptyAction}
                    </div>
                  ) : null}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const state = stateColumn
                  ? statusColor(row.original.cells[stateColumn]?.color)
                  : null;
                return (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() ? 'selected' : undefined}
                  >
                    {row.getVisibleCells().map((cell, index) => (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          'py-2',
                          cell.column.id === '__select__' &&
                            'w-8 pr-0 select-none',
                          alignRight.has(cell.column.id) && 'text-right'
                        )}
                        // The state rail. box-shadow rather than a border so it does not take
                        // part in the layout, and on the leading cell so it survives whatever
                        // column order the user's saved preference produces.
                        style={
                          index === 0 && state
                            ? { boxShadow: `inset 2px 0 0 0 ${state}` }
                            : undefined
                        }
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <Paginator table={table} onNavigate={onNavigate} />
    </div>
  );
}

/**
 * Column visibility is the one place the two models genuinely disagree.
 *
 * TanStack treats it as client state. ColdFront treats it as a saved per-user preference:
 * `BaseTable.configure()` reads the selection only from the user config, never from the query
 * string, so unlike sorting and paging it cannot be driven by a partial reload. This does the
 * same thing the Django UI's table-config modal does -- PATCH the user-config API -- and then
 * reloads the table. TanStack state updates immediately so the checkbox responds, and the server
 * remains the thing that decides which columns actually render.
 */
function ColumnPicker({
  table,
  columns,
  visibility,
  onChange,
}: {
  table: TableProps;
  columns: { name: string; label: string }[];
  visibility: VisibilityState;
  onChange: (next: VisibilityState) => void;
}) {
  const [saving, setSaving] = useState(false);
  if (columns.length < 2) return null;

  const toggle = async (name: string) => {
    const next = { ...visibility, [name]: !visibility[name] };
    onChange(next);
    setSaving(true);

    // The config root is a dotted path, e.g. "tables.AllocationTable" -> {tables: {…: {columns}}}.
    const selected = columns
      .filter((column) => next[column.name])
      .map((column) => column.name);
    const payload = table.config_root
      .split('.')
      .reduceRight<unknown>((value, key) => ({ [key]: value }), {
        columns: selected,
      });

    try {
      const response = await fetch(table.config_url, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': csrfToken(),
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(String(response.status));
      router.reload({ only: ['table'] });
    } catch {
      // Put the checkbox back rather than showing columns the server will not render.
      onChange(visibility);
    } finally {
      setSaving(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-7" disabled={saving}>
          <SlidersHorizontal className="mr-1.5 size-3.5" />
          Columns
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 overflow-y-auto">
        <DropdownMenuLabel>Visible columns</DropdownMenuLabel>
        {columns.map((column) => (
          <DropdownMenuCheckboxItem
            key={column.name}
            checked={Boolean(visibility[column.name])}
            onSelect={(event) => {
              event.preventDefault();
              void toggle(column.name);
            }}
          >
            {column.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
