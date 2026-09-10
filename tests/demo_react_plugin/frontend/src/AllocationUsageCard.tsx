// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useState } from 'react';
import { Card, Badge, Button } from '@coldfront/ui';

/**
 * Rendered into the `right_page` slot of every allocation detail page.
 *
 * Props come from `AllocationSidebarExtension.right_page()` on the server.
 *
 * This component deliberately exercises both halves of the plugin frontend contract at once:
 *
 *   - `useState`, `Card`, `Badge` and `Button` all come from the host through the import map.
 *     A hook only works if this module and ColdFront share one React instance, so a wrong
 *     externals list or import map throws "Invalid hook call" the moment this renders. The
 *     shadcn components need no CSS from this plugin -- their classes are in the host stylesheet.
 *
 *   - The `className`s below are raw Tailwind utilities written in this file. ColdFront's build
 *     never scanned this directory, so none of them exist in the host stylesheet. They are styled
 *     only because frontend/src/styles.css compiled them into this plugin's own plugin.css.
 *     If plugin stylesheets were not wired up, the layout below would collapse to unstyled text
 *     while the Card and Button around it kept working -- which is exactly the failure this is
 *     here to make visible.
 */
export default function AllocationUsageCard({
  allocation,
  widget_count,
  percent_used,
}: {
  allocation: string;
  widget_count: number;
  percent_used: number;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card header="Demo Plugin Usage">
      <p className="mb-3 flex items-center gap-2 text-sm">
        <Badge value={`${percent_used}%`} color="info" />
        <span>of {allocation} used.</span>
      </p>

      {/* Utilities the host has no reason to emit: proof this plugin's CSS is doing the work. */}
      <div className="border-primary/40 mb-3 grid grid-cols-2 gap-3 rounded-lg border-2 border-dashed p-3">
        <span className="text-muted-foreground text-xs tracking-widest uppercase">
          Widgets
        </span>
        <span className="text-right font-mono text-lg tabular-nums">
          {widget_count}
        </span>
      </div>

      <Button
        variant="outline"
        size="sm"
        onClick={() => setExpanded((value) => !value)}
      >
        {expanded ? 'Hide' : 'Show'} details
      </Button>

      {expanded ? (
        <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Allocation</dt>
          <dd className="text-right">{allocation}</dd>
          <dt className="text-muted-foreground">Widgets installed</dt>
          <dd className="text-right">{widget_count}</dd>
        </dl>
      ) : null}
    </Card>
  );
}
