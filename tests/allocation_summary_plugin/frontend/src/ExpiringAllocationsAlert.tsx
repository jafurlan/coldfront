// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import { Alert, AlertDescription, AlertTitle, Button } from '@coldfront/ui';
import { formatDate, type Expiring } from './types';

/**
 * Rendered into the `alerts` slot of a project detail page, and only while something is actually
 * expiring -- `ProjectSummaryExtension.alerts()` returns nothing otherwise, and a site that finds
 * it noisy can switch it off from the configuration page without losing the card.
 *
 * This is the one moment on the page that is allowed to be loud, so it is also the only place
 * the warm end of the palette appears: an amber rule and mark, everything else in ordinary ink.
 * `--warning-foreground` is ink meant for a saturated amber ground and would disappear against
 * this one in dark mode.
 */
export default function ExpiringAllocationsAlert({
  count,
  deadline,
  url,
}: Expiring) {
  return (
    <Alert
      // The stock alert is a two-column grid built around an icon slot. `flex` replaces that
      // (tailwind-merge resolves the display utility, leaving the grid columns inert) so the
      // action can sit at the end of the row rather than under the text.
      className="border-warning/40 bg-warning/5 mb-4 flex items-center justify-between gap-4"
    >
      <div className="flex items-center gap-2.5">
        <span
          style={{ backgroundColor: 'var(--warning)' }}
          className="size-2 shrink-0 rounded-full"
          aria-hidden="true"
        />
        <div>
          <AlertTitle>
            {count === 1 ? '1 allocation ends' : `${count} allocations end`} by{' '}
            {formatDate(deadline)}
          </AlertTitle>
          <AlertDescription>
            Renew or extend {count === 1 ? 'it' : 'them'} before access ends.
          </AlertDescription>
        </div>
      </div>

      <Button variant="outline" size="sm" asChild>
        <Link href={url}>Review allocations</Link>
      </Button>
    </Alert>
  );
}
