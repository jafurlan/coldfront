// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * What the summary card asks the API for.
 *
 * Types are hand-written and narrow. A plugin can generate a client from `/api/schema/` the way
 * the host does, but for five fields off one endpoint the generated client is more machinery than
 * the plugin needs, and `host.api` already handles the parts that are easy to get wrong -- the
 * deployment prefix, the session cookie, CSRF, the 401 redirect.
 */

import { queryOptions } from '@tanstack/react-query';
import type { PluginHost } from '@coldfront/plugin-sdk';

/** Statuses that mean "waiting on a decision", as against "running". */
const PENDING_STATUSES = ['requested', 'renew'] as const;

/** Only the fields the card renders; the request asks for exactly these with `?fields=`. */
export interface AllocationRow {
  id: number;
  display: string;
  slug: string;
  end_date: string | null;
}

interface Page<T> {
  count: number;
  results: T[];
}

export interface ProjectSummary {
  active: number;
  pending: number;
  expiring: AllocationRow[];
  expiringCount: number;
}

/** How many rows of the expiring list to show before summarising the rest. */
const EXPIRING_SHOWN = 5;

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Whole days from today until `endDate`; negative once the date has passed. */
export function daysUntil(endDate: string): number {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${endDate}T00:00:00`).getTime() - midnight.getTime()) / 86_400_000);
}

/**
 * Counts by state, plus the allocations running out soonest.
 *
 * Counted server-side rather than by fetching every allocation and tallying: `limit=1` makes each
 * count one row and a total, so a project with a thousand allocations costs what a project with
 * three does.
 *
 * The API cannot express "ends between today and the cutoff" -- `end_date` filters on or before --
 * so the query asks for on-or-before and the days remaining are worked out in the component. That
 * also picks up allocations already past their end date but still marked active, which are the
 * ones most worth seeing.
 */
export function projectSummaryQuery(host: PluginHost, projectId: number, withinDays: number) {
  return queryOptions({
    queryKey: ['project_summary', projectId, withinDays],
    queryFn: async (): Promise<ProjectSummary> => {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() + withinDays);

      const count = (status: string) =>
        host.api
          .get<Page<AllocationRow>>('ras/allocations/', {
            project_id: projectId,
            status,
            limit: 1,
          })
          .then((page) => page.count);

      const [active, pendingCounts, expiring] = await Promise.all([
        count('active'),
        Promise.all(PENDING_STATUSES.map(count)),
        host.api.get<Page<AllocationRow>>('ras/allocations/', {
          project_id: projectId,
          status: 'active',
          end_date: isoDate(cutoff),
          ordering: 'end_date',
          limit: EXPIRING_SHOWN,
          fields: 'id,display,slug,end_date',
        }),
      ]);

      return {
        active,
        pending: pendingCounts.reduce((total, value) => total + value, 0),
        expiring: expiring.results,
        expiringCount: expiring.count,
      };
    },
  });
}
