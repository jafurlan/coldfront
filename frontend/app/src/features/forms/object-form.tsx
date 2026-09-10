// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * A model's create or edit page, built from what the server says its form is.
 *
 * There is no per-model screen here and there should not be: the fields, their labels, their
 * validation and which of them even exist come from `form-schema`, and the payload goes back to
 * the same Django form that described it. That is what keeps one validation path serving both
 * frontends -- `attr_`/`ext_`/`rel_` handling, the `requiredAction` permission gate, every
 * `clean()` and the concurrency check all apply without a second implementation.
 *
 * Two consequences shape this component:
 *
 * 1. The field set is not fixed. A field marked `reloads` changes which other fields exist, so
 *    changing it re-fetches the schema with the form's current values -- the same round trip
 *    HTMX makes, and not resolvable in the browser, because which extensions apply depends on the
 *    chosen resource and which objects are choosable depends on `restrict()`.
 * 2. Validation is the server's. Everything the browser could check, the server checks anyway,
 *    and only the server can check the rest, so errors arrive from the save and are put back
 *    against their fields.
 */

import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription, AlertTitle, Button, Skeleton } from '@coldfront/ui';

import { formSchemaQuery, submitForm, type FormModel } from '../../api/queries.js';
import type { FormFieldDescriptor, FormSchema } from '../../api/types.js';
import { ApiError } from '../../lib/api.js';
import { FormControl } from './control.js';
import { asString, isScalar } from './values.js';

export interface ObjectFormProps {
  model: FormModel;
  /** Which registered view's form. Defaults to `add`, or `edit` when `objectId` is given. */
  view?: string;
  objectId?: number;
  title: string;
  submitLabel: string;
  onSaved: (object: Record<string, unknown>) => void;
  onCancel: () => void;
}

type Values = Record<string, unknown>;
type FieldErrors = Record<string, string[]>;

/** The name Django puts errors under when they belong to the form rather than to a field. */
const NON_FIELD_ERRORS = '__all__';

export function ObjectForm({
  model,
  view,
  objectId,
  title,
  submitLabel,
  onSaved,
  onCancel,
}: ObjectFormProps) {
  // What the server needs to rebuild the dynamic fields. Only the fields that trigger a reload
  // are in the query key, so typing in a text box does not re-request the form.
  const [reloadValues, setReloadValues] = useState<Record<string, string>>({});
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<FieldErrors>({});

  const schema = useQuery(formSchemaQuery({ model, view, objectId, values: reloadValues }));

  // The field set changes under us, so the values are seeded from each schema as it arrives --
  // and only for fields that are new, or the server's initial would overwrite what has been typed.
  const seeded = useRef<string | null>(null);
  useEffect(() => {
    const data = schema.data;
    if (data === undefined) {
      return;
    }
    const fingerprint = data.fields.map((field) => field.name).join(',');
    if (seeded.current === fingerprint) {
      return;
    }
    seeded.current = fingerprint;
    setValues((previous) => seedValues(data, previous));
  }, [schema.data]);

  const save = useMutation({
    mutationFn: (body: Values) => submitForm(model, body, { view, objectId }),
    onSuccess: (object) => {
      setErrors({});
      onSaved(object);
    },
    onError: (error: Error) => {
      setErrors(fieldErrors(error));
    },
  });

  const fields = useMemo(
    () => (schema.data?.fields ?? []).filter((field) => !field.hidden),
    [schema.data],
  );

  if (schema.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (schema.isError || schema.data === undefined) {
    return (
      <Alert variant="destructive">
        <AlertTitle>This form could not be loaded</AlertTitle>
        <AlertDescription>
          {schema.error?.message ?? 'The server returned nothing.'}
        </AlertDescription>
      </Alert>
    );
  }

  function change(descriptor: FormFieldDescriptor, value: unknown) {
    setValues((previous) => ({ ...previous, [descriptor.name]: value }));
    if (descriptor.reloads) {
      // Send the whole form, as `hx-include` does: the server rebuilds every dynamic field from
      // the complete state, not from the one that changed.
      setReloadValues(toQuery({ ...values, [descriptor.name]: value }));
    }
  }

  return (
    <form
      className="flex max-w-3xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(values);
      }}
      // The server is the validator, and it validates the same payload either way. Letting the
      // browser refuse a submit first would mean two sets of rules, one of them incomplete.
      noValidate
    >
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>

      {(errors[NON_FIELD_ERRORS] ?? []).length > 0 && (
        <Alert variant="destructive">
          <AlertTitle>This could not be saved</AlertTitle>
          <AlertDescription>
            <ul className="flex flex-col gap-1">
              {errors[NON_FIELD_ERRORS]?.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {save.isError && Object.keys(errors).length === 0 && (
        <Alert variant="destructive">
          <AlertTitle>This could not be saved</AlertTitle>
          <AlertDescription>{save.error.message}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-5">
        {fields.map((descriptor) => (
          <FormControl
            key={descriptor.name}
            descriptor={descriptor}
            value={values[descriptor.name]}
            onChange={(value) => change(descriptor, value)}
            errors={errors[descriptor.name] ?? []}
          />
        ))}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : submitLabel}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={save.isPending}>
          Cancel
        </Button>
        {/* Refetching is visible because a reloading field can take a round trip to answer. */}
        {schema.isFetching && <span className="text-xs text-muted-foreground">Updating form…</span>}
      </div>
    </form>
  );
}

/**
 * Take the server's initial values for fields we do not already have a value for.
 *
 * Hidden fields are seeded too and posted back untouched: `_init_time` is how
 * `CheckLastUpdatedMixin` tells a stale form from a current one, and dropping it would either
 * disable that check or fail every save.
 */
function seedValues(schema: FormSchema, previous: Values): Values {
  const next: Values = {};
  for (const field of schema.fields) {
    next[field.name] = field.name in previous ? previous[field.name] : (field.initial ?? '');
  }
  return next;
}

/** The form's state as query parameters, which is how the reload round trip carries it. */
function toQuery(values: Values): Record<string, string> {
  const query: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    if (isScalar(value) && value !== '') {
      query[name] = asString(value);
    }
  }
  return query;
}

/**
 * DRF's 400 body, which for this endpoint is the Django form's errors: `{field: [message, ...]}`.
 */
function fieldErrors(error: Error): FieldErrors {
  if (!(error instanceof ApiError) || error.status !== 400) {
    return {};
  }
  const body = error.body;
  if (typeof body !== 'object' || body === null) {
    return {};
  }

  const errors: FieldErrors = {};
  for (const [field, messages] of Object.entries(body as Record<string, unknown>)) {
    if (Array.isArray(messages)) {
      errors[field] = messages.map((message) => String(message));
    } else if (typeof messages === 'string') {
      errors[field] = [messages];
    }
  }
  return errors;
}
