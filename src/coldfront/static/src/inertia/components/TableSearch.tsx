// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { router } from '@inertiajs/react';
import { Search } from 'lucide-react';
import { Input } from '../ui/shadcn/input';
import type { FormProps, ModelProps } from '../types';

/**
 * The quick-search field that sits in a table panel's toolbar.
 *
 * Shared by the list page and the child-object tabs, which run the same filterset machinery on
 * the server and so should not have two spellings of the same control. The full filter set stays
 * on the Django page for now.
 */
export function TableSearch({
  model,
  filterForm,
}: {
  model: ModelProps;
  /** The serialized filterset form; no form means the model has no filterset. */
  filterForm: FormProps | null;
}) {
  if (!filterForm) return null;

  const applyFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget).entries()) {
      if (value) params.append(key, String(value));
    }
    router.get(`${window.location.pathname}?${params.toString()}`);
  };

  return (
    <form onSubmit={applyFilters} className="flex items-center gap-2">
      <div className="relative">
        <Search className="text-muted-foreground/70 pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
        <Input
          type="search"
          name="q"
          placeholder={`Search ${model.verbose_name_plural}`}
          className="h-7 w-56 pl-8 text-xs"
          defaultValue={
            new URLSearchParams(window.location.search).get('q') ?? ''
          }
        />
      </div>
    </form>
  );
}
