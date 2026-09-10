// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@coldfront/ui';
import type { PluginHost, SlotContext } from '@coldfront/plugin-sdk';

import { daysUntil, projectSummaryQuery, type AllocationRow } from './api.js';
import { useExpiringWithinDays } from './settings.js';

interface Project {
  id: number;
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
    </div>
  );
}

function ExpiringRow({ allocation }: { allocation: AllocationRow }) {
  if (allocation.end_date === null) {
    return null;
  }

  const days = daysUntil(allocation.end_date);
  const overdue = days < 0;

  return (
    <li className="flex items-baseline justify-between gap-3 py-1">
      {/* The allocation page is part of the SPA, so this is an in-app navigation rather than a
          page load. A plugin links to core routes the same way the host does. */}
      <Link
        to="/ras/allocations/$id"
        params={{ id: String(allocation.id) }}
        className="truncate text-sm text-primary hover:underline"
      >
        {allocation.slug || allocation.display}
      </Link>
      <Badge variant={overdue ? 'destructive' : days <= 7 ? 'warning' : 'secondary'}>
        {overdue ? `${-days} days ago` : `in ${days} days`}
      </Badge>
    </li>
  );
}

/**
 * The card injected into the project detail page.
 *
 * Rendered by the host inside an error boundary, so throwing here degrades to a message in the
 * card's place rather than blanking the page around it.
 */
export function SummaryCard({ object, host }: SlotContext<Project> & { host: PluginHost }) {
  const withinDays = useExpiringWithinDays(host);
  const projectId = object?.id ?? 0;
  const summary = useQuery(projectSummaryQuery(host, projectId, withinDays));

  if (summary.isPending) {
    return <Skeleton className="h-48 w-full" />;
  }

  if (summary.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Allocation summary unavailable</AlertTitle>
        <AlertDescription>{summary.error.message}</AlertDescription>
      </Alert>
    );
  }

  const { active, pending, expiring, expiringCount } = summary.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Allocation summary</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="flex gap-8">
          <Stat label="Active" value={active} />
          <Stat label="Pending" value={pending} />
        </div>

        <div>
          <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">
            Ending within {withinDays} days
          </p>
          {expiringCount === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing expiring soon.</p>
          ) : (
            <ul className="divide-y divide-border">
              {expiring.map((allocation) => (
                <ExpiringRow key={allocation.id} allocation={allocation} />
              ))}
            </ul>
          )}
          {expiringCount > expiring.length && (
            <p className="pt-2 text-xs text-muted-foreground">
              and {expiringCount - expiring.length} more
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
