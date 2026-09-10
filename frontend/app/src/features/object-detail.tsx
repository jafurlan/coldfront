// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, useParams } from '@tanstack/react-router';
import { Badge, Button, cn } from '@coldfront/ui';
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
 * The button onto a model's edit form.
 *
 * In-app once that form's page has landed, a full page load into Django until then -- the same
 * per-model switch the sidebar and the Add button use, so the three cannot disagree about whether
 * a model's form is ported.
 */
export function EditButton({
  model,
  id,
  legacyUrl,
  label = 'Edit',
}: {
  model: string;
  id: number;
  legacyUrl: string;
  label?: string;
}) {
  const path = editPath(model);

  return (
    <Button variant="outline" size="sm" asChild>
      {path === null ? (
        <a href={`${legacyUrl}edit/`}>{label}</a>
      ) : (
        <Link to={path} params={{ id: String(id) }}>
          {label}
        </Link>
      )}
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
      {tabs.map((tab) =>
        tab.component === undefined ? (
          <a
            key={tab.id}
            href={tab.legacyUrl ?? '#'}
            className="rounded-t-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
          >
            {tab.label}
            <TabBadge badge={tab.badge} />
            <span aria-hidden className="ml-1 text-xs opacity-60">
              ↗
            </span>
          </a>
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
            <TabBadge badge={tab.badge} />
          </Link>
        ),
      )}
    </div>
  );
}

function TabBadge({ badge }: { badge: string | null }) {
  if (badge === null) {
    return null;
  }
  return (
    <Badge variant="secondary" className="ml-2">
      {badge}
    </Badge>
  );
}
