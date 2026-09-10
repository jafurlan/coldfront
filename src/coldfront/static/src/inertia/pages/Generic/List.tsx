// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import { DataTable } from '../../components/DataTable';
import { Slot } from '../../components/Slot';
import { TableSearch } from '../../components/TableSearch';
import { Button } from '../../ui/shadcn/button';
import type {
  ActionProps,
  FormProps,
  ModelProps,
  TableProps,
} from '../../types';

/**
 * The generic object-list page.
 *
 * Nothing here knows what model it is showing. Everything -- columns, filters, buttons -- comes
 * from props the server derived from the model, its table and its filterset. That is why a plugin
 * that registers those three things in Python gets this page with no JavaScript of its own: the
 * client resolver falls back to `Generic/List` when no `<app>/<model>/List` component exists.
 *
 * The table is the page. Everything above it is deliberately quiet -- a name and the one or two
 * things you can do to the collection -- so that the grid is what the eye lands on.
 */
export default function GenericList({
  model,
  table,
  actions,
  filter_form,
}: {
  model: ModelProps;
  table: TableProps;
  actions: ActionProps[];
  filter_form: FormProps | null;
}) {
  // A `multi` action operates on a selection, so it belongs to the table's selection bar rather
  // than the page header -- as a header button it would have nothing to act on. This split is
  // also what fixes them: they were rendered as links, and GET on a bulk view just redirects back.
  const pageActions = actions.filter((action) => !action.multi);
  const bulkActions = actions.filter((action) => action.multi);
  const primary = pageActions[0];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight capitalize">
          {model.verbose_name_plural}
        </h1>
        <div className="flex items-center gap-2">
          <Slot name="list_buttons" />
          {pageActions.map((action) => (
            <Button
              key={action.name}
              size="sm"
              variant={action === primary ? 'default' : 'outline'}
              asChild
            >
              <Link href={action.url}>{action.label}</Link>
            </Button>
          ))}
        </div>
      </div>

      <DataTable
        table={table}
        toolbar={<TableSearch model={model} filterForm={filter_form} />}
        bulkActions={bulkActions}
        emptyAction={
          primary ? (
            <Button size="sm" asChild>
              <Link href={primary.url}>{primary.label}</Link>
            </Button>
          ) : null
        }
      />
    </>
  );
}
