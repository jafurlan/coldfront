// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, useParams } from '@tanstack/react-router';
import { Button, cn } from '@coldfront/ui';
import type { ReactNode } from 'react';

import { editPath } from './navigation/routes.js';
import type { MergedTab } from './object-tabs.js';

/** One labelled value in a detail card's definition list. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children ?? '—'}</dd>
    </div>
  );
}

/**
 * The `$tab` segment of the active URL, or undefined when the details page itself is showing.
 *
 * Read loosely on purpose: the detail route and its `$tab` child are both matched on a tab URL,
 * and only the child has the param.
 */
export function useActiveTab(): string | undefined {
  return useParams({ strict: false }).tab;
}

/**
 * The button onto a model's edit form, when this build has one.
 */
export function EditButton({
  model,
  id,
  label = 'Edit',
}: {
  model: string;
  id: number;
  label?: string;
}) {
  const path = editPath(model);
  if (path === null) {
    return null;
  }

  return (
    <Button variant="outline" size="sm" asChild>
      <Link to={path} params={{ id: String(id) }}>
        {label}
      </Link>
    </Button>
  );
}

export interface TabBarProps {
  tabs: MergedTab[];
  activeTab: string | undefined;
  /** The detail route and its `$tab` child. Literal paths, so the links stay typed. */
  detailTo: '/ras/allocations/$id' | '/ras/projects/$id';
  tabTo: '/ras/allocations/$id/$tab' | '/ras/projects/$id/$tab';
  id: number;
}

/**
 * The row of tabs on a detail page.
 *
 * A tab with a React component is an in-app link; one without is still a real page in the Django
 * UI, so it links out rather than pretending not to exist. That distinction is the per-tab
 * strangler switch, and it is why this reads `MergedTab` rather than the server's list directly.
 */
export function TabBar({ tabs, activeTab, detailTo, tabTo, id }: TabBarProps) {
  if (tabs.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-border">
      <Link
        to={detailTo}
        params={{ id: String(id) }}
        className={cn(
          'rounded-t-md px-3 py-2 text-sm',
          activeTab === undefined
            ? 'border-b-2 border-primary font-medium text-foreground'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        Overview
      </Link>
      {/*
        A tab with no component is one the server named and this build has not implemented, so it
        is shown disabled rather than hidden -- the model has it, this interface does not yet.
      */}
      {tabs.map((tab) =>
        tab.component === undefined ? (
          <span
            key={tab.id}
            title="Not implemented yet"
            className="cursor-default rounded-t-md px-3 py-2 text-sm text-muted-foreground/50"
          >
            {tab.label}
          </span>
        ) : (
          <Link
            key={tab.id}
            to={tabTo}
            params={{ id: String(id), tab: tab.id }}
            className={cn(
              'rounded-t-md px-3 py-2 text-sm',
              activeTab === tab.id
                ? 'border-b-2 border-primary font-medium text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
          </Link>
        ),
      )}
    </div>
  );
}
