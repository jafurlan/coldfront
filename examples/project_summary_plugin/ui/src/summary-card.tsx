// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The card injected into the project detail page.
 *
 * An allocation is a time-boxed grant, so the question this card exists to answer is "what am I
 * about to lose?" -- not "how many do I have". The counts are therefore one line of prose and the
 * body is a runway: each allocation near its end date gets a rail whose filled length is the time
 * it has left, as a fraction of the warning window. A short bar reads as urgent before any number
 * is read, which is the reason to draw it rather than list dates.
 *
 * Colour appears only where it means urgency, and only through the host's tokens, so the card
 * follows the light and dark themes it is dropped into instead of announcing itself.
 *
 * Rendered by the host inside an error boundary, so throwing here degrades to an empty space
 * rather than blanking the page around it.
 */

import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
  cn,
} from '@coldfront/ui';
import type { PluginHost, SlotContext } from '@coldfront/plugin-sdk';

import { daysUntil, projectSummaryQuery, type AllocationRow } from './api.js';
import { useExpiringWithinDays } from './settings.js';

interface Project {
  id: number;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** Complete on its own, because it is also the text equivalent of the rail beside it. */
function remaining(days: number): string {
  if (days < 0) {
    return `ended ${plural(-days, 'day')} ago`;
  }
  if (days === 0) {
    return 'ends today';
  }
  return `${plural(days, 'day')} left`;
}

function horizon(withinDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + withinDays);
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/**
 * Time left, drawn to scale against the warning window.
 *
 * An allocation past its end date has nothing left to draw, so the track itself is tinted instead
 * -- an empty rail beside a full one reads as missing data rather than as overdue.
 */
function Rail({ days, withinDays }: { days: number; withinDays: number }) {
  const overdue = days < 0;
  const fraction = overdue ? 0 : Math.min(1, Math.max(days, 0) / Math.max(withinDays, 1));

  return (
    <div
      // The row's own text says how long is left, so this is decoration for a screen reader.
      aria-hidden
      className={cn(
        'mt-1.5 h-1 w-full overflow-hidden rounded-full',
        overdue ? 'bg-destructive/25' : 'bg-muted',
      )}
    >
      <div
        className={cn('h-full rounded-full', days <= 7 ? 'bg-warning' : 'bg-primary')}
        style={{ width: `${String(Math.round(fraction * 100))}%` }}
      />
    </div>
  );
}

function RunwayRow({ allocation, withinDays }: { allocation: AllocationRow; withinDays: number }) {
  if (allocation.end_date === null) {
    return null;
  }

  const days = daysUntil(allocation.end_date);

  return (
    <li>
      <div className="flex items-baseline justify-between gap-4">
        {/* The allocation page is part of the SPA, so this is an in-app navigation rather than a
            page load. A plugin links to core routes exactly as the host does. */}
        <Link
          to="/ras/allocations/$id"
          params={{ id: String(allocation.id) }}
          className="truncate text-sm hover:underline"
        >
          {allocation.slug || allocation.display}
        </Link>
        <span
          className={cn(
            'shrink-0 text-sm tabular-nums',
            days < 0
              ? 'font-medium text-destructive'
              : days <= 7
                ? 'font-medium text-warning-foreground'
                : 'text-muted-foreground',
          )}
        >
          {remaining(days)}
        </span>
      </div>
      <Rail days={days} withinDays={withinDays} />
    </li>
  );
}

export function SummaryCard({ object, host }: SlotContext<Project> & { host: PluginHost }) {
  const withinDays = useExpiringWithinDays(host);
  const projectId = object?.id ?? 0;
  const summary = useQuery(projectSummaryQuery(host, projectId, withinDays));

  if (summary.isPending) {
    return <Skeleton className="h-56 w-full" />;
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
  const hidden = expiringCount - expiring.length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Allocations</CardTitle>
        {/* Counts as a sentence. They are context for the runway below, not the point of the
            card, and a row of large figures under small labels would claim otherwise. */}
        <p className="text-sm text-muted-foreground">
          <span className="font-medium tabular-nums text-foreground">{active}</span> active
          {pending > 0 && (
            <>
              , <span className="font-medium tabular-nums text-foreground">{pending}</span> awaiting
              review
            </>
          )}
        </p>
      </CardHeader>

      <CardContent>
        {expiringCount === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing ends before {horizon(withinDays)}.</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground">
              Ending in the next {plural(withinDays, 'day')}
            </p>
            <ul className="flex flex-col gap-3">
              {expiring.map((allocation) => (
                <RunwayRow key={allocation.id} allocation={allocation} withinDays={withinDays} />
              ))}
            </ul>
            {hidden > 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                and {plural(hidden, 'more')} in this window
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
