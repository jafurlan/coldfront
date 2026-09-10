// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@tanstack/react-router';
import { Badge } from '@coldfront/ui';
import type { ReactNode } from 'react';

import type { NestedTag } from '../api/generated/types.gen.js';
import { detailPath } from '../features/navigation/routes.js';

/**
 * A reference to another object, linked when this build has a page for its model.
 *
 * There is no URL in the payload to follow -- the client owns its URL space, so a reference is a
 * model and an id and this turns that into a route. A model with no page renders as text, which is
 * the honest rendering of "you cannot go there from here".
 */
export function ObjectRef({
  model,
  value,
}: {
  model: string;
  value: { id: number; display: string } | null | undefined;
}): ReactNode {
  if (value === null || value === undefined) {
    return '—';
  }

  const path = detailPath(model);
  if (path === null) {
    return value.display;
  }
  return (
    <Link to={path} params={{ id: String(value.id) }} className="text-primary hover:underline">
      {value.display}
    </Link>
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
