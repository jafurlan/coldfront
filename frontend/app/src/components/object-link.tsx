// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@tanstack/react-router';
import { Badge } from '@coldfront/ui';
import type { ReactNode } from 'react';

import type { NestedTag } from '../api/generated/types.gen.js';

/**
 * A reference to an object whose own page has not been ported yet.
 *
 * The brief serializers carry `display_url`, the object's canonical UI page, which today is a
 * Django page and after cutover is an SPA one. A plain anchor is correct for as long as the first
 * is true; when a model is ported, its references move to `<Link>` one at a time -- see how
 * `ProjectRef` below does it now that the project page exists.
 */
export function LegacyObjectLink({
  value,
}: {
  value: { display: string; display_url?: string } | null | undefined;
}): ReactNode {
  if (value === null || value === undefined) {
    return '—';
  }
  if (!value.display_url) {
    return value.display;
  }
  return (
    <a href={value.display_url} className="text-primary hover:underline">
      {value.display}
    </a>
  );
}

/**
 * A reference to a project.
 *
 * An in-app link, because the project page is ported. The brief serializer does not carry the
 * project's id as a separate field, but `id` is on every brief representation, so the route
 * params can be built without a second request.
 */
export function ProjectRef({
  value,
}: {
  value: { id: number; display: string } | null | undefined;
}): ReactNode {
  if (value === null || value === undefined) {
    return '—';
  }
  return (
    <Link
      to="/ras/projects/$id"
      params={{ id: String(value.id) }}
      className="text-primary hover:underline"
    >
      {value.display}
    </Link>
  );
}

/** Tags render identically everywhere they appear. */
export function TagList({ tags }: { tags: NestedTag[] | undefined }): ReactNode {
  if (tags === undefined || tags.length === 0) {
    return null;
  }
  return (
    <span className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <Badge key={tag.id} variant="outline">
          {tag.display}
        </Badge>
      ))}
    </span>
  );
}

/** Timestamps are shown as dates: the tables that display them are scanned, not audited. */
export function shortDate(value: string | null | undefined): string {
  return (value ?? '').slice(0, 10);
}
