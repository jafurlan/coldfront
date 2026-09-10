// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Badge, type BadgeProps } from '@coldfront/ui';

/**
 * ColdFront's ChoiceSets carry Bootstrap colour names, which the Django UI renders directly as
 * `text-bg-{color}`. The SPA has its own variants, so the mapping happens here, once, rather than
 * the API inventing a second colour vocabulary for one client.
 */
const VARIANTS: Record<string, BadgeProps['variant']> = {
  success: 'success',
  danger: 'destructive',
  warning: 'warning',
  info: 'secondary',
  primary: 'default',
  secondary: 'secondary',
};

export function statusVariant(color: string | null | undefined): BadgeProps['variant'] {
  return (color !== null && color !== undefined && VARIANTS[color]) || 'outline';
}

export function StatusBadge({ label, color }: { label: string; color?: string | null }) {
  return <Badge variant={statusVariant(color)}>{label}</Badge>;
}
