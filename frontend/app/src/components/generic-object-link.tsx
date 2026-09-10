// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { GenericObject } from '../api/generated/types.gen.js';

/**
 * Render a generic relation -- a `GenericForeignKey` the API returns as `{id, type, display, url}`.
 *
 * The referenced object can be any model, so there is no typed route to link to; `url` is whatever
 * that object's canonical page is, which for the length of the strangler window is usually still a
 * Django page. Hence a plain anchor rather than a `<Link>`.
 */
export function GenericObjectLink({
  value,
  className,
}: {
  value: GenericObject | null | undefined;
  className?: string;
}) {
  if (value === null || value === undefined) {
    return null;
  }

  // Nothing guarantees a referenced model defines get_absolute_url(), so the label has to stand on
  // its own.
  if (value.url === null) {
    return <span className={className}>{value.display}</span>;
  }

  return (
    <a href={value.url} className={className ?? 'text-primary hover:underline'}>
      {value.display}
    </a>
  );
}
