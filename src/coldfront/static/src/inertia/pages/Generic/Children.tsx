// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { DataTable } from '../../components/DataTable';
import { ObjectHeader } from '../../components/ObjectHeader';
import { Slot } from '../../components/Slot';
import { TableSearch } from '../../components/TableSearch';
import { Button } from '../../ui/shadcn/button';
import type {
  ActionProps,
  BreadcrumbProps,
  FormProps,
  ModelProps,
  ObjectProps,
  TableProps,
  TabProps,
} from '../../types';

/**
 * The generic child-objects page: one object's tab showing a table of related records.
 *
 * This is a project's Users tab, its Allocations tab, its Publications tab -- five tabs on
 * Project alone, plus whatever a plugin registers, all from this one component. Like the other
 * generic screens it knows nothing about the models involved: `object` is the parent, `model` is
 * the child, and `table` was serialized from the same django-tables2 class the Django UI renders.
 *
 * It is the record page and the list page joined at the seam they already shared -- the object
 * header above, the table below -- which is exactly what `generic/object_children.html` does by
 * extending the object template and filling in the content block with a table.
 */
export default function GenericChildren({
  object,
  model,
  table,
  actions,
  filter_form,
  breadcrumbs,
  tabs,
  extra_actions,
}: {
  /** The parent object the tab belongs to. */
  object: ObjectProps;
  /** The *child* model being listed, which is what the table and its actions are about. */
  model: ModelProps;
  table: TableProps;
  actions: ActionProps[];
  filter_form: FormProps | null;
  breadcrumbs: BreadcrumbProps[];
  tabs: TabProps[];
  /** The tab's own header buttons -- the data form of its `extra_controls` block. */
  extra_actions?: ActionProps[];
}) {
  // As on the list page, `multi` actions belong to the table's selection bar, not the header.
  const pageActions = actions.filter((action) => !action.multi);
  const bulkActions = actions.filter((action) => action.multi);

  return (
    <>
      <ObjectHeader object={object} breadcrumbs={breadcrumbs} tabs={tabs}>
        <Slot name="list_buttons" />
        {/* Buttons the tab contributed lead, as `extra_controls` does in the Django header. */}
        {(extra_actions ?? []).map((action) => (
          <Button key={action.name} size="sm" asChild>
            <a href={action.url}>{action.label}</a>
          </Button>
        ))}
        {pageActions.map((action) => (
          <Button key={action.name} size="sm" variant="outline" asChild>
            <a href={action.url}>{action.label}</a>
          </Button>
        ))}
      </ObjectHeader>

      <DataTable
        table={table}
        toolbar={<TableSearch model={model} filterForm={filter_form} />}
        bulkActions={bulkActions}
      />
    </>
  );
}
