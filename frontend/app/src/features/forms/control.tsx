// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * One field of a server-described form.
 *
 * Everything here is driven by the descriptor, so a model gets its create and edit pages from a
 * route and a registry entry rather than a hand-written screen -- the same bargain the list and
 * detail pages make, and the reason 354 `register_model_view` calls on the Django side are mostly
 * the same eight views.
 *
 * An unrecognised `widget` renders a text box. The server already promises to send a sane
 * fallback, and a form that refused to render because one field was unfamiliar would take a whole
 * page down over a plugin's own field class.
 */

import { Checkbox, FormField, Input, Select, Textarea } from '@coldfront/ui';

import type { FormFieldDescriptor } from '../../api/types.js';
import { ReferenceSelect } from './reference-select.js';
import { asString, asStringArray } from './values.js';

export interface ControlProps {
  descriptor: FormFieldDescriptor;
  value: unknown;
  onChange: (value: unknown) => void;
  errors: string[];
}

/** The input types that map straight onto an `<input type=...>`. */
const INPUT_TYPES: Record<string, string> = {
  text: 'text',
  number: 'number',
  date: 'date',
  datetime: 'datetime-local',
  time: 'time',
  email: 'email',
  url: 'url',
  password: 'password',
  slug: 'text',
  bytes: 'text',
  money: 'text',
};

export function FormControl({ descriptor, value, onChange, errors }: ControlProps) {
  const id = `field-${descriptor.name}`;
  const invalid = errors.length > 0;
  const describedBy =
    [descriptor.help_text !== '' ? `${id}-description` : null, invalid ? `${id}-errors` : null]
      .filter((part) => part !== null)
      .join(' ') || undefined;

  return (
    <FormField
      id={id}
      label={descriptor.label}
      required={descriptor.required}
      description={descriptor.help_text}
      errors={errors}
    >
      <Control
        id={id}
        descriptor={descriptor}
        value={value}
        onChange={onChange}
        invalid={invalid}
        describedBy={describedBy}
      />
    </FormField>
  );
}

interface InnerProps extends Omit<ControlProps, 'errors'> {
  id: string;
  invalid: boolean;
  describedBy: string | undefined;
}

function Control({ id, descriptor, value, onChange, invalid, describedBy }: InnerProps) {
  const shared = {
    id,
    disabled: descriptor.disabled,
    'aria-invalid': invalid,
    'aria-describedby': describedBy,
  };

  if (descriptor.widget === 'reference' || descriptor.widget === 'reference-multiple') {
    return (
      <ReferenceSelect
        id={id}
        descriptor={descriptor}
        value={value}
        onChange={onChange}
        invalid={invalid}
        describedBy={describedBy}
      />
    );
  }

  if (descriptor.widget === 'checkbox') {
    return (
      <Checkbox {...shared} checked={value === true} onChange={(e) => onChange(e.target.checked)} />
    );
  }

  if (descriptor.widget === 'select' || descriptor.widget === 'multi-select') {
    const multiple = descriptor.widget === 'multi-select';
    return (
      <Select
        {...shared}
        multiple={multiple}
        className={multiple ? 'h-auto min-h-24' : undefined}
        value={multiple ? asStringArray(value) : asString(value)}
        onChange={(event) => {
          if (multiple) {
            onChange([...event.target.selectedOptions].map((option) => option.value));
          } else {
            onChange(event.target.value);
          }
        }}
      >
        {!multiple && !descriptor.required && <option value="">—</option>}
        {(descriptor.choices ?? []).map((choice) => (
          <option key={asString(choice.value)} value={asString(choice.value)}>
            {choice.label}
          </option>
        ))}
      </Select>
    );
  }

  if (
    descriptor.widget === 'textarea' ||
    descriptor.widget === 'markdown' ||
    descriptor.widget === 'json'
  ) {
    return (
      <Textarea
        {...shared}
        value={asString(value)}
        onChange={(event) => onChange(event.target.value)}
        // Monospace only where the content is structured; prose fields stay prose.
        className={descriptor.widget === 'json' ? 'font-mono text-xs' : undefined}
      />
    );
  }

  return (
    <Input
      {...shared}
      type={INPUT_TYPES[descriptor.widget] ?? 'text'}
      value={asString(value)}
      minLength={descriptor.constraints.min_length}
      maxLength={descriptor.constraints.max_length}
      min={descriptor.constraints.minimum}
      max={descriptor.constraints.maximum}
      step={descriptor.constraints.multiple_of}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
