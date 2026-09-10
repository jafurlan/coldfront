// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * A control for a field that points at another model.
 *
 * The options are fetched rather than inlined, which is the server's decision and a deliberate
 * one: `DynamicModelChoiceField` exists to avoid the query that rendering every option costs, and
 * a deployment's user list is not something to put in a form description.
 *
 * It searches rather than paging. A select that quietly held the first hundred rows would be
 * wrong in exactly the case that matters -- the user you cannot find is the one you needed -- so
 * the count is always shown and the search goes to the server.
 */

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Input, Select, cn } from '@coldfront/ui';

import type { FormFieldDescriptor } from '../../api/types.js';
import { apiRequest } from '../../lib/api.js';
import { asString, asStringArray } from './values.js';

const OPTION_LIMIT = 100;

interface Choice {
  id: number;
  display: string;
}

interface ChoicePage {
  count: number;
  results: Choice[];
}

function optionsQuery(api: string, params: Record<string, unknown>, search: string) {
  return {
    queryKey: ['reference-options', api, params, search],
    staleTime: 30_000,
    queryFn: () =>
      apiRequest<ChoicePage>(api, {
        params: {
          // `brief=1` trims each row to its identifying fields, which is all a list of options
          // needs and a fraction of the bytes.
          brief: 1,
          limit: OPTION_LIMIT,
          q: search || undefined,
          ...stringParams(params),
        },
      }),
  };
}

/**
 * The widget's own filtering, minus the parts that cannot be honoured yet.
 *
 * A `$fieldname` value means "whatever the user chose in that other field", which is how the
 * Django widget narrows tenants by tenant group. Resolving those needs the rest of the form's
 * state; until it is wired through, dropping them shows more options rather than none.
 */
function stringParams(params: Record<string, unknown>): Record<string, string> {
  const resolved: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string' && !value.startsWith('$')) {
      resolved[key] = value;
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      resolved[key] = String(value);
    }
  }
  return resolved;
}

export interface ReferenceSelectProps {
  id: string;
  descriptor: FormFieldDescriptor;
  value: unknown;
  onChange: (value: unknown) => void;
  invalid: boolean;
  describedBy: string | undefined;
}

export function ReferenceSelect({
  id,
  descriptor,
  value,
  onChange,
  invalid,
  describedBy,
}: ReferenceSelectProps) {
  const [search, setSearch] = useState('');
  const reference = descriptor.reference;
  const api = reference?.api ?? null;

  const options = useQuery({
    ...optionsQuery(api ?? '', reference?.params ?? {}, search),
    enabled: api !== null,
  });

  if (api === null) {
    // The server could not name an endpoint for this model, so there is nothing to fetch from.
    // Saying so beats an empty select that looks like "no matches".
    return (
      <p className="text-sm text-muted-foreground">
        This field points at {reference?.model ?? 'another record'}, which has no API endpoint to
        list.
      </p>
    );
  }

  const rows = options.data?.results ?? [];
  const total = options.data?.count ?? 0;
  const truncated = total > rows.length;

  return (
    <div className="flex flex-col gap-1.5">
      {/*
        Shown only once there is more than a screenful. Below that the select is the search, and a
        second box to type in would be noise.
      */}
      {(truncated || search !== '') && (
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={`Search ${descriptor.label.toLowerCase()}`}
          aria-label={`Search ${descriptor.label}`}
          className="h-8 text-xs"
        />
      )}

      <Select
        id={id}
        multiple={reference?.multiple ?? false}
        value={selectValue(value, reference?.multiple ?? false)}
        disabled={descriptor.disabled}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={cn(reference?.multiple === true && 'h-auto min-h-24')}
        onChange={(event) => {
          if (reference?.multiple === true) {
            onChange([...event.target.selectedOptions].map((option) => option.value));
          } else {
            onChange(event.target.value === '' ? null : event.target.value);
          }
        }}
      >
        {reference?.multiple !== true && <option value="">—</option>}
        {rows.map((row) => (
          <option key={row.id} value={String(row.id)}>
            {row.display}
          </option>
        ))}
      </Select>

      {options.isError && (
        <p className="text-xs text-destructive">The options could not be loaded.</p>
      )}
      {truncated && (
        <p className="text-xs text-muted-foreground">
          Showing {rows.length} of {total}. Search to narrow the list.
        </p>
      )}
    </div>
  );
}

function selectValue(value: unknown, multiple: boolean): string | string[] {
  return multiple ? asStringArray(value) : asString(value);
}
