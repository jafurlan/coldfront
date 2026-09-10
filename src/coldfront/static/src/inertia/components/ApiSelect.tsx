// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { Button } from '../ui/shadcn/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '../ui/shadcn/command';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/shadcn/popover';
import { Badge } from '../ui/Card';
import { cn } from '../lib/utils';
import type { ChoiceProps, FieldProps } from '../types';

/**
 * A combobox whose options come from ColdFront's REST API.
 *
 * `APISelectWidget` already publishes the endpoint as `data-url`, and `DynamicModelChoiceMixin`
 * narrows the inlined choices to whatever is currently selected. So the server hands us both the
 * current value's label and the URL to search, and this component reuses the existing API rather
 * than needing a parallel one built for the frontend.
 */
export function ApiSelect({
  field,
  value,
  multiple,
  onChange,
}: {
  field: FieldProps;
  value: unknown;
  multiple: boolean;
  onChange: (value: unknown) => void;
}) {
  // Seed with the server-provided choices so the current selection has a label before any fetch.
  const [options, setOptions] = useState<ChoiceProps[]>(field.choices ?? []);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!field.api_url) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const url = new URL(field.api_url!, window.location.origin);
      if (query) url.searchParams.set('q', query);
      url.searchParams.set('limit', '50');
      fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
        credentials: 'same-origin',
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (!data) return;
          const results = (data.results ?? data) as Record<string, unknown>[];
          setOptions(
            results.map((item) => ({
              value: item.id as number,
              label: String(item.display ?? item.name ?? item.id),
            }))
          );
        })
        .catch(() => {
          /* Aborted or offline: keep whatever options we already have. */
        })
        .finally(() => setLoading(false));
      // Debounced so typing does not issue a request per keystroke.
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [field.api_url, query]);

  const selected = useMemo(
    () =>
      multiple
        ? ((value as unknown[] | null)?.map(String) ?? [])
        : value == null || value === ''
          ? []
          : [String(value)],
    [value, multiple]
  );

  /** Labels can come from either the seeded choices or the latest search results. */
  const labelFor = (key: string) =>
    [...options, ...(field.choices ?? [])].find(
      (choice) => String(choice.value) === key
    )?.label ?? key;

  const toggle = (key: string) => {
    if (!multiple) {
      onChange(selected[0] === key ? '' : key);
      setOpen(false);
      return;
    }
    onChange(
      selected.includes(key)
        ? selected.filter((item) => item !== key)
        : [...selected, key]
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={field.disabled}
          id={`id_${field.html_name}`}
          className="w-full justify-between font-normal"
        >
          <span className="flex flex-wrap items-center gap-1 overflow-hidden">
            {selected.length === 0 ? (
              <span className="text-muted-foreground">Select&hellip;</span>
            ) : multiple ? (
              selected.map((key) => <Badge key={key} value={labelFor(key)} />)
            ) : (
              labelFor(selected[0])
            )}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        className="w-(--radix-popover-trigger-width) p-0"
        align="start"
      >
        {/* Filtering happens on the server, so the built-in client filter is turned off. */}
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={loading ? 'Searching…' : 'Search…'}
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>
              {loading ? 'Searching…' : 'No results.'}
            </CommandEmpty>
            <CommandGroup>
              {!multiple && !field.required && selected.length > 0 ? (
                <CommandItem
                  value="__clear__"
                  onSelect={() => {
                    onChange('');
                    setOpen(false);
                  }}
                >
                  <X className="mr-2 size-4" />
                  Clear selection
                </CommandItem>
              ) : null}
              {options.map((choice) => {
                const key = String(choice.value);
                return (
                  <CommandItem
                    key={key}
                    value={key}
                    onSelect={() => toggle(key)}
                  >
                    <Check
                      className={cn(
                        'mr-2 size-4',
                        selected.includes(key) ? 'opacity-100' : 'opacity-0'
                      )}
                    />
                    {choice.label}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
