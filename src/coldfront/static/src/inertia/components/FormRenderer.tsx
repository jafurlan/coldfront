// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useForm } from '@tanstack/react-form';
import { router } from '@inertiajs/react';
import { ApiSelect } from './ApiSelect';
import { Alert, AlertDescription } from '../ui/shadcn/alert';
import { Button } from '../ui/shadcn/button';
import { Checkbox } from '../ui/shadcn/checkbox';
import { Input } from '../ui/shadcn/input';
import { Label } from '../ui/shadcn/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/shadcn/select';
import { Textarea } from '../ui/shadcn/textarea';
import { cn } from '../lib/utils';
import type { FieldProps, FormProps } from '../types';

/**
 * Form state. Keys are the names Django expects on POST (`html_name`, which carries any form
 * prefix). The union is deliberately concrete and bounded: TanStack's own value types are
 * structurally recursive, and letting one of those through makes the compiler give up on the
 * whole form ("type instantiation is excessively deep").
 */
type FieldValue = string | number | boolean | null | File | string[];
type FormValues = Record<string, FieldValue>;

/** Field types rendered as a native <select> rather than a shadcn one. */
const MULTI_SELECT = 'select-multiple';

/** Stands in for "nothing selected": Radix rejects a <SelectItem> whose value is "". */
const EMPTY_CHOICE = '\u0000empty';

function initialValues(form: FormProps): FormValues {
  const values: FormValues = {};
  for (const name of form.field_order) {
    values[form.fields[name].html_name] = (form.fields[name].value ??
      '') as FieldValue;
  }
  return values;
}

function isEmpty(value: FieldValue): boolean {
  if (value == null || value === '') return true;
  return Array.isArray(value) && value.length === 0;
}

/**
 * Build client-side validators from what the server already told us about the field.
 *
 * Nothing here is a business rule. `required`, `maxlength`, `min`, `max` and the widget type all
 * arrive in the props because Django put them there, so this is a *projection* of the server's
 * own definition, not a second copy of it. Anything more interesting -- uniqueness, cross-field
 * constraints, quota checks -- stays where it can actually be enforced, and the POST is still the
 * only thing that can accept or reject the form.
 */
function validatorsFor(field: FieldProps) {
  return {
    onBlur: ({ value }: { value: FieldValue }) => {
      if (field.required && isEmpty(value)) {
        return `${field.label} is required.`;
      }
      if (isEmpty(value)) return undefined;

      if (typeof value === 'string') {
        const maxLength = Number(field.attrs.maxlength);
        if (maxLength && value.length > maxLength) {
          return `Must be ${maxLength} characters or fewer.`;
        }
        if (
          field.type === 'email' &&
          !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
        ) {
          return 'Enter a valid email address.';
        }
        if (field.type === 'url' && !/^https?:\/\/\S+$/i.test(value)) {
          return 'Enter a valid URL.';
        }
        if (field.type === 'number') {
          const numeric = Number(value);
          if (Number.isNaN(numeric)) return 'Enter a number.';
          const min = field.attrs.min;
          const max = field.attrs.max;
          if (min !== undefined && numeric < Number(min)) {
            return `Must be at least ${min}.`;
          }
          if (max !== undefined && numeric > Number(max)) {
            return `Must be at most ${max}.`;
          }
        }
      }
      return undefined;
    },
  };
}

/**
 * A field whose widget carries htmx attributes re-renders the whole form when it changes.
 *
 * `HTMXSelect` (coldfront/forms/widgets/select.py) sets hx-get="." and hx-include="#form_fields",
 * which is how the Django UI rebuilds a form after, say, picking a Resource. Those attributes are
 * passed straight through by `serialize_form`, so the React form can honour the same contract
 * without the server knowing which frontend is asking.
 */
function triggersReload(field: FieldProps): boolean {
  return 'hx-get' in field.attrs || 'hx-post' in field.attrs;
}

function FieldInput({
  field,
  value,
  invalid,
  onChange,
  onBlur,
}: {
  field: FieldProps;
  value: FieldValue;
  invalid: boolean;
  onChange: (value: FieldValue) => void;
  onBlur: () => void;
}) {
  const id = `id_${field.html_name}`;
  const text = value == null ? '' : String(value);
  const invalidProps = { 'aria-invalid': invalid || undefined };

  if (field.type.startsWith('api-select')) {
    return (
      <ApiSelect
        field={field}
        value={value}
        multiple={field.type === 'api-select-multiple'}
        onChange={(next) => onChange(next as FieldValue)}
      />
    );
  }

  if (field.type === MULTI_SELECT) {
    // shadcn's Select is single-value only; multi-select keeps the native control.
    return (
      <select
        id={id}
        multiple
        disabled={field.disabled}
        onBlur={onBlur}
        className={cn(
          'border-input bg-transparent w-full rounded-md border px-3 py-2 text-sm',
          invalid && 'border-destructive'
        )}
        value={((value as string[] | null) ?? []).map(String)}
        onChange={(event) =>
          onChange(Array.from(event.target.selectedOptions, (o) => o.value))
        }
      >
        {/* Django's empty choice is not a real option in a multi-select. */}
        {(field.choices ?? [])
          .filter((choice) => choice.value !== null && choice.value !== '')
          .map((choice) => (
            <option key={String(choice.value)} value={String(choice.value)}>
              {choice.label}
            </option>
          ))}
      </select>
    );
  }

  if (field.type === 'select') {
    const choices = field.choices ?? [];
    // Django's empty choice arrives as {value: null, label: "---------"}. Rendering it with
    // String(choice.value) would make a <SelectItem value="null">, so choosing "---------" would
    // post the literal string "null" -- which the server reads as a value, not as "nothing
    // selected", and rejects. Radix also forbids an item whose value is "", hence the sentinel.
    const items = choices.filter(
      (choice) => choice.value !== null && choice.value !== ''
    );
    const clearable = !field.required || items.length < choices.length;

    return (
      <Select
        value={text}
        disabled={field.disabled}
        onValueChange={(next) => {
          onChange(next === EMPTY_CHOICE ? '' : next);
          onBlur();
        }}
      >
        <SelectTrigger id={id} className="w-full" {...invalidProps}>
          <SelectValue placeholder="---------" />
        </SelectTrigger>
        <SelectContent>
          {clearable ? (
            <SelectItem value={EMPTY_CHOICE}>---------</SelectItem>
          ) : null}
          {items.map((choice) => (
            <SelectItem key={String(choice.value)} value={String(choice.value)}>
              {choice.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  switch (field.type) {
    case 'checkbox':
      return (
        <Checkbox
          id={id}
          disabled={field.disabled}
          checked={Boolean(value)}
          onBlur={onBlur}
          onCheckedChange={(checked) => onChange(checked === true)}
        />
      );

    case 'textarea':
    case 'markdown':
      return (
        <Textarea
          id={id}
          rows={Number(field.attrs.rows ?? 5)}
          disabled={field.disabled}
          value={text}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value)}
          {...invalidProps}
        />
      );

    case 'file':
      return (
        <Input
          id={id}
          type="file"
          disabled={field.disabled}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.files?.[0] ?? null)}
          {...invalidProps}
        />
      );

    case 'date':
    case 'time':
    case 'number':
    case 'email':
    case 'url':
    case 'password':
    case 'datetime':
      return (
        <Input
          id={id}
          // "datetime" maps to the HTML input type "datetime-local".
          type={field.type === 'datetime' ? 'datetime-local' : field.type}
          disabled={field.disabled}
          value={text}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value)}
          {...invalidProps}
        />
      );

    default:
      return (
        <Input
          id={id}
          type="text"
          disabled={field.disabled}
          value={text}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value)}
          {...invalidProps}
        />
      );
  }
}

/**
 * Render and submit a Django form described by props.
 *
 * TanStack Form owns the field state, touched/dirty tracking and the cheap client-side checks.
 * It does NOT own validation authority: the form posts to its own URL, Django binds and validates
 * exactly as it does for the template UI, and on failure re-renders this same component with the
 * errors attached to each field. That remains the most important property of this design -- one
 * set of rules, on the server, which the two frontends cannot disagree about.
 */
export function FormRenderer({
  form,
  returnUrl,
  isNew,
  children,
}: {
  form: FormProps;
  returnUrl?: string | null;
  isNew?: boolean;
  children?: ReactNode;
}) {
  const [submitting, setSubmitting] = useState(false);

  const tsForm = useForm({
    defaultValues: initialValues(form),
    onSubmit: async ({ value }) => {
      setSubmitting(true);
      await new Promise<void>((resolve) => {
        router.post(
          window.location.pathname + window.location.search,
          {
            ...value,
            // Django distinguishes save / create by the submit button's name.
            [isNew ? '_create' : '_update']: '1',
          },
          {
            // Inertia would otherwise send this as application/json, and Django only fills
            // request.POST from form encodings -- so the view would bind an *empty* form and
            // every field would fail "required". forceFormData sends multipart/form-data, which
            // Django parses into request.POST and request.FILES exactly as a browser form post.
            forceFormData: true,
            preserveScroll: true,
            onFinish: () => resolve(),
          }
        );
      });
      setSubmitting(false);
    },
  });

  /*
   * The shape of the form, not its values. A validation failure re-renders with the same shape,
   * so the user's in-progress edits are left alone; a dynamic reload (below) adds or removes
   * fields, and only then is a reset correct.
   */
  const shape = useMemo(
    () => form.field_order.map((n) => `${n}:${form.fields[n].type}`).join('|'),
    [form]
  );
  const knownShape = useRef(shape);

  useEffect(() => {
    if (knownShape.current === shape) return;
    knownShape.current = shape;
    // Safe to take the server's values wholesale: the reload below sent the current ones, and
    // ObjectEditView.get seeds `initial` from the query string, so they come back echoed.
    tsForm.reset(initialValues(form));
  }, [shape, form, tsForm]);

  /** Re-fetch just the form, carrying what the user has typed so far. */
  const reloadForm = () => {
    const data: Record<string, string> = {};
    for (const [key, value] of Object.entries(tsForm.state.values)) {
      // Files cannot travel on a GET; every other field round-trips as a string.
      if (value instanceof File || value == null || value === '') continue;
      data[key] = Array.isArray(value) ? value.join(',') : String(value);
    }
    router.reload({ only: ['form'], data });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void tsForm.handleSubmit();
  };

  const visible = (name: string) => !form.meta_fields.includes(name);

  return (
    <form onSubmit={submit} id="form_fields">
      {form.non_field_errors.map((error, index) => (
        <Alert variant="destructive" className="mb-4" key={index}>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ))}

      {form.fieldsets.map((fieldset, index) => (
        <fieldset className="mb-6 last:mb-0" key={fieldset.legend ?? index}>
          {fieldset.legend ? (
            <h2 className="mb-4 border-b pb-1.5 font-medium">
              {fieldset.legend}
            </h2>
          ) : null}

          {fieldset.fields.filter(visible).map((name) => {
            const field = form.fields[name];
            if (field.type === 'hidden') {
              return (
                <tsForm.Field key={name} name={field.html_name}>
                  {(api) => (
                    <input
                      type="hidden"
                      name={field.html_name}
                      value={
                        api.state.value == null ? '' : String(api.state.value)
                      }
                      readOnly
                    />
                  )}
                </tsForm.Field>
              );
            }

            return (
              <tsForm.Field
                key={name}
                name={field.html_name}
                validators={validatorsFor(field)}
              >
                {(api) => {
                  /*
                   * Server errors are shown until the user touches the field. TanStack's dirty
                   * tracking is what makes that possible -- the Inertia useForm version had to
                   * leave a stale "this field is invalid" on screen while the user fixed it.
                   */
                  const serverErrors = api.state.meta.isDirty
                    ? []
                    : field.errors;
                  const clientErrors = api.state.meta.errors.filter(Boolean);
                  const errors = [...serverErrors, ...clientErrors].map(String);

                  return (
                    /*
                     * Label above input, in one column. The old layout put a right-aligned label
                     * in a 12rem gutter, which is a Bootstrap horizontal form: it reads as two
                     * unrelated columns, and the eye has to travel back and forth across a gap to
                     * pair a name with its field. Stacked keeps the pair together and leaves the
                     * measure short enough to scan.
                     */
                    <div className="mb-4 max-w-xl">
                      <Label
                        htmlFor={`id_${field.html_name}`}
                        className="mb-1.5"
                      >
                        {field.label}
                        {field.required ? (
                          <>
                            <span
                              className="text-destructive"
                              aria-hidden="true"
                            >
                              *
                            </span>
                            <span className="sr-only">(required)</span>
                          </>
                        ) : null}
                      </Label>
                      <FieldInput
                        field={field}
                        value={api.state.value}
                        invalid={errors.length > 0}
                        onChange={(next) => {
                          api.handleChange(next);
                          if (triggersReload(field)) reloadForm();
                        }}
                        onBlur={api.handleBlur}
                      />
                      {field.help_text ? (
                        <p className="text-muted-foreground mt-1.5 max-w-[60ch] text-xs">
                          {field.help_text}
                        </p>
                      ) : null}
                      {errors.map((error, i) => (
                        <p
                          className="text-destructive mt-1.5 text-xs"
                          key={`${error}-${i}`}
                        >
                          {error}
                        </p>
                      ))}
                    </div>
                  );
                }}
              </tsForm.Field>
            );
          })}
        </fieldset>
      ))}

      {/* Fields the layout never placed -- concurrency tokens and the like -- still have to post. */}
      {form.unlisted_fields.filter(visible).map((name) => (
        <tsForm.Field key={name} name={form.fields[name].html_name}>
          {(api) => (
            <input
              type="hidden"
              name={form.fields[name].html_name}
              value={api.state.value == null ? '' : String(api.state.value)}
              readOnly
            />
          )}
        </tsForm.Field>
      ))}

      {children}

      {/* The button names what happens, and keeps naming it while it is happening. */}
      <div className="mt-6 flex items-center justify-end gap-2 border-t pt-4">
        {returnUrl ? (
          <Button variant="ghost" asChild>
            <a href={returnUrl}>Cancel</a>
          </Button>
        ) : null}
        <Button type="submit" disabled={submitting}>
          {submitting
            ? isNew
              ? 'Creating\u2026'
              : 'Saving\u2026'
            : isNew
              ? 'Create'
              : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
