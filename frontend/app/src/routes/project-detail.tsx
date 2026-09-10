// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, createRoute, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Separator,
  Skeleton,
} from '@coldfront/ui';

import { modelMetaQuery, projectQuery } from '../api/queries.js';
import type { Project } from '../api/generated/types.gen.js';
import type { ObjectTab } from '../api/types.js';
import { LegacyObjectLink, TagList, shortDate } from '../components/object-link.js';
import { Field, TabBar, useActiveTab } from '../features/object-detail.js';
import { editPath } from '../features/navigation/routes.js';
import { ObjectTabOutlet, mergeTabs } from '../features/object-tabs.js';
import { Slot } from '../plugins/slots.js';
import { Route as rootRoute } from './root.js';

const MODEL = 'ras.project';

/**
 * The project detail page: everything that does not change between tabs.
 *
 * A layout route with one static `$tab` child, resolved from the tab registry at render time. The
 * child is a child and not a sibling so that this route stays in the active match on a tab URL --
 * a sibling means `useParams()` here throws, and every tab switch remounts the page.
 */
function ProjectDetail() {
  const { id } = detailRoute.useParams();
  const activeTab = useActiveTab();
  const navigate = useNavigate();
  const projectId = Number(id);

  const meta = useQuery(modelMetaQuery(MODEL));
  const project = useQuery(projectQuery(projectId));

  if (project.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (project.isError || project.data === undefined) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not load this project</AlertTitle>
        <AlertDescription>
          {project.error?.message ?? 'The project was not returned.'}
        </AlertDescription>
      </Alert>
    );
  }

  const object = project.data;
  const tabs = mergeTabs(
    MODEL,
    (object.tabs ?? []) as unknown as ObjectTab[],
    (meta.data?.views ?? []).map((view) => view.name),
  );
  const current = activeTab === undefined ? undefined : tabs.find((tab) => tab.id === activeTab);
  const permitted = object.permitted_actions ?? {};

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/ras/projects" className="text-sm text-muted-foreground hover:text-foreground">
          ← {meta.data?.verbose_name_plural ?? 'Projects'}
        </Link>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{object.name}</h1>
          {object.description !== undefined && object.description !== '' && (
            <p className="text-sm text-muted-foreground">{object.description}</p>
          )}
        </div>
        <div className="flex-1" />
        <Slot name="object.detail.actions" model={MODEL} object={object} />
        {permitted.change === true && <EditButton id={projectId} url={object.display_url} />}
      </div>

      <Slot name="object.detail.alerts" model={MODEL} object={object} />

      <Separator />

      <TabBar
        tabs={tabs}
        activeTab={activeTab}
        detailTo="/ras/projects/$id"
        tabTo="/ras/projects/$id/$tab"
        id={projectId}
      />

      {current !== undefined ? (
        <ObjectTabOutlet tab={current} object={object} model={MODEL} />
      ) : activeTab !== undefined ? (
        // A tab in the URL that no longer resolves: a plugin was disabled, or the object stopped
        // qualifying for it. Say so rather than showing the details page under the wrong tab.
        <Alert>
          <AlertTitle>No such tab</AlertTitle>
          <AlertDescription>
            This project has no “{activeTab}” tab. It may belong to a plugin that is no longer
            enabled.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="flex flex-col gap-6">
              <DetailCard object={object} />
              <Slot name="object.detail.left" model={MODEL} object={object} />
            </div>
            <div className="flex flex-col gap-6">
              <Slot name="object.detail.right" model={MODEL} object={object} />
            </div>
          </div>
          <Slot name="object.detail.full" model={MODEL} object={object} />
        </div>
      )}

      {/* Keeping the classic page one click away for the length of the strangler window. */}
      <p className="text-xs text-muted-foreground">
        <a href={object.display_url} className="hover:underline">
          Open in the classic interface ↗
        </a>
        {' · '}
        <button
          type="button"
          className="hover:underline"
          onClick={() => void navigate({ to: '/ras/projects' })}
        >
          Back to the list
        </button>
      </p>
    </div>
  );
}

/** In-app once this model's form page has landed, a full page load into Django until then. */
function EditButton({ id, url }: { id: number; url: string }) {
  const path = editPath(MODEL);

  return (
    <Button variant="outline" size="sm" asChild>
      {path === null ? (
        <a href={`${url}edit/`}>Edit</a>
      ) : (
        <Link to={path} params={{ id: String(id) }}>
          Edit
        </Link>
      )}
    </Button>
  );
}

/** The object's own fields. A tab replaces it; the detail slots surround it. */
function DetailCard({ object }: { object: Project }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Details</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Slug">{object.slug}</Field>
          <Field label="Owner">
            <LegacyObjectLink value={object.owner} />
          </Field>
          <Field label="Group">
            <LegacyObjectLink value={object.group} />
          </Field>
          <Field label="Tenant">
            <LegacyObjectLink value={object.tenant} />
          </Field>
          <Field label="Users">{object.user_count}</Field>
          <Field label="Allocations">{object.allocation_count}</Field>
          <Field label="Created">{shortDate(object.created)}</Field>
          <Field label="Last updated">{shortDate(object.last_updated)}</Field>
          <Field label="Tags">
            <TagList tags={object.tags} />
          </Field>
        </dl>
      </CardContent>
    </Card>
  );
}

export const detailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ras/projects/$id',
  component: ProjectDetail,
});

/**
 * One statically declared child for every tab.
 *
 * The tab is resolved from the registry at render time rather than each becoming its own route, so
 * a plugin adding a tab never has to touch the route tree -- which is what would force
 * `router.update()` after creation and break deep links and match stability. The layout renders
 * the tab itself, so this child has no component of its own.
 */
export const detailTabRoute = createRoute({
  getParentRoute: () => detailRoute,
  path: '$tab',
});
