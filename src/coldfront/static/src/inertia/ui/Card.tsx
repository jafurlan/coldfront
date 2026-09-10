// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { CSSProperties, ReactNode } from 'react';
import {
  Card as ShadCard,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from './shadcn/card';
import { Badge as ShadBadge } from './shadcn/badge';
import { cn } from '../lib/utils';

/**
 * ColdFront's card and badge, now thin wrappers over shadcn.
 *
 * These keep their original prop signatures on purpose: both are exported from `@coldfront/ui` and
 * already used by installed plugins, so the component library swap has to be invisible at the call
 * site. The demo plugin's card is the regression test for that -- it was written against the
 * Bootstrap version and is not being changed.
 *
 * Panels are flat by design. A drop shadow means "this floats above the page", which is true of a
 * popover and false of a card, so cards carry a border against the cooler page ground instead and
 * shadow is left to the components that actually leave the plane.
 */
export function Card({
  header,
  children,
  footer,
  className,
}: {
  header?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <ShadCard
      className={cn('mb-4 gap-0 rounded-lg py-0 shadow-none', className)}
    >
      {/* shadcn's header carries `[.border-b]:pb-6`, whose compiled selector outranks a plain
          `py-3`, so the override has to match the same variant or the header comes out 12px on
          top and 24px underneath. Same for the footer. */}
      {header ? (
        <CardHeader className="border-b px-4 py-3 [.border-b]:pb-3">
          <CardTitle className="text-[0.9375rem]">{header}</CardTitle>
        </CardHeader>
      ) : null}
      <CardContent className="px-4 py-3">{children}</CardContent>
      {footer ? (
        <CardFooter className="text-muted-foreground border-t px-4 py-3 [.border-t]:pt-3">
          {footer}
        </CardFooter>
      ) : null}
    </ShadCard>
  );
}

/**
 * Colour names arriving from the server are Bootstrap's (`success`, `danger`, ...), because they
 * come from Python -- ChoiceSet.colors and ColoredLabelColumn. Mapping them here rather than
 * migrating the Python is what keeps this a frontend-only change.
 *
 * The mapping is to a *tint*, not a fill. Twenty-five saturated pills down a status column is
 * the loudest thing on a list page and tells an operator nothing they could not read from the
 * word itself; a tinted chip with coloured text keeps the same scanning cue at a fraction of
 * the ink. Solid fills are kept for the one badge that has to survive on a coloured ground.
 */
const BADGE_COLORS: Record<string, string> = {
  primary: 'border-primary/25 bg-primary/10 text-primary',
  secondary: 'border-border bg-muted text-muted-foreground',
  success: 'border-success/25 bg-success/10 text-success',
  danger: 'border-destructive/25 bg-destructive/10 text-destructive',
  warning: 'border-warning/35 bg-warning/15 text-warning-foreground',
  info: 'border-info/25 bg-info/10 text-info',
  light: 'border-border bg-muted text-muted-foreground',
  dark: 'border-foreground/20 bg-foreground/10 text-foreground',
};

export function Badge({
  value,
  color = 'secondary',
  className,
  style,
}: {
  value: ReactNode;
  color?: string;
  className?: string;
  /** For colours that arrive as row data (hex tags, ColoredLabelColumn) -- see Cell.tsx. */
  style?: CSSProperties;
}) {
  return (
    <ShadBadge
      variant="outline"
      className={cn(
        'rounded-sm px-1.5 py-0 font-medium',
        style ? undefined : (BADGE_COLORS[color] ?? BADGE_COLORS.secondary),
        className
      )}
      style={style}
    >
      {value}
    </ShadBadge>
  );
}
