// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import { Card, statusColor } from '@coldfront/ui';
import { formatDate, type Expiring, type StatusCount } from './types';

/**
 * Rendered into the `right_page` slot of every project detail page.
 *
 * Props come from `ProjectSummaryExtension.right_page()` on the server, and every number here is
 * counted against a queryset restricted to the viewer -- so this card shows what the reader could
 * open, not what exists.
 *
 * It is deliberately unremarkable to look at. A plugin card sits inside a page it does not own,
 * beside cards it did not write, so the interesting design decision is to have no voice of its
 * own: ColdFront's flat bordered card, its rule that colour is a mark rather than a fill, its
 * right-aligned tabular figures. Statuses wear the colours the server sends; amber is reserved
 * for time running out, so it appears on one row only.
 */

/** One status: a coloured mark, its name, and how many. The whole row navigates. */
function StatusRow({ status }: { status: StatusCount }) {
  const color = statusColor(status.color);

  return (
    <li>
      <Link
        href={status.url}
        className="hover:bg-muted/60 -mx-2 flex items-center gap-2 rounded-sm px-2 py-1 transition-colors"
      >
        <span
          // Per-status colour arrives as data, so it cannot be a Tailwind class: the compiler
          // only emits utilities it can read as literal strings.
          style={color ? { backgroundColor: color } : undefined}
          className="size-1.5 shrink-0 rounded-full"
          aria-hidden="true"
        />
        <span className="truncate">{status.label}</span>
        <span className="ml-auto tabular-nums">{status.count}</span>
      </Link>
    </li>
  );
}

export default function ProjectAllocationSummary({
  total,
  statuses,
  expiring,
  all_url,
  config_url,
}: {
  total: number;
  statuses: StatusCount[];
  expiring: Expiring;
  all_url: string;
  config_url: string | null;
}) {
  return (
    <Card
      header="Allocation status"
      footer={
        <div className="flex items-baseline justify-between gap-3">
          {/* Names the whole set, not a subtotal -- with closed statuses hidden the rows
              above deliberately do not add up to it. */}
          {total > 0 ? (
            <Link
              href={all_url}
              className="hover:text-foreground transition-colors"
            >
              All {total} allocation{total === 1 ? '' : 's'}
            </Link>
          ) : (
            <span />
          )}
          {config_url ? (
            // Named for what it opens. The window below comes from a setting, and a reader who
            // wonders why it is 30 days should not have to go looking for the page that says so.
            <Link
              href={config_url}
              className="hover:text-foreground transition-colors"
            >
              Configure
            </Link>
          ) : null}
        </div>
      }
    >
      {statuses.length > 0 ? (
        <ul>
          {statuses.map((status) => (
            <StatusRow key={status.value} status={status} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">
          {total > 0
            ? 'Every allocation on this project is closed.'
            : 'No allocations on this project yet.'}
        </p>
      )}

      {expiring.count > 0 ? (
        // Same row, amber mark. Amber already means "time running out" everywhere else in
        // ColdFront, so the mark carries the meaning and the text stays in ordinary ink --
        // `--warning-foreground` is ink for an amber ground, and would vanish on this one in
        // dark mode. The urgency belongs to the banner at the top of the page; this is the
        // calm reference.
        <Link
          href={expiring.url}
          className="hover:bg-muted/60 border-border -mx-2 mt-1 flex items-center gap-2 border-t px-2 pt-2 pb-1 transition-colors"
        >
          <span
            style={{ backgroundColor: 'var(--warning)' }}
            className="size-1.5 shrink-0 rounded-full"
            aria-hidden="true"
          />
          <span className="truncate">
            Ending by {formatDate(expiring.deadline)}
          </span>
          <span className="ml-auto tabular-nums">{expiring.count}</span>
        </Link>
      ) : null}
    </Card>
  );
}
