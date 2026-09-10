// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { FormRenderer } from '../../components/FormRenderer';
import { Card } from '../../ui/Card';
import type { FormProps, ModelProps, ObjectProps } from '../../types';

/**
 * The generic add/edit page.
 *
 * The form's layout, fields, widgets and errors are all server-described, so this component never
 * needs to know which model it is editing -- and a plugin's form renders here unmodified.
 */
export default function GenericEdit({
  object,
  model,
  form,
  return_url,
}: {
  object: ObjectProps | null;
  model: ModelProps;
  form: FormProps;
  return_url: string | null;
}) {
  const isNew = !object?.id;

  return (
    // A form is read top to bottom, one field at a time, so it is held to a column rather than
    // stretched across a 1600px monitor.
    <div className="max-w-3xl">
      <div className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight">
          {isNew ? (
            <>New {model.verbose_name}</>
          ) : (
            <span className="capitalize">{model.verbose_name}</span>
          )}
        </h1>
        {isNew ? null : (
          <p className="text-muted-foreground mt-0.5">{object.display}</p>
        )}
      </div>
      <Card>
        <FormRenderer form={form} returnUrl={return_url} isNew={isNew} />
      </Card>
    </div>
  );
}
