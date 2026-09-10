// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, createRoute, useNavigate, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Separator,
  Skeleton,
  cn,
} from '@coldfront/ui';

import { apiRequest } from '../lib/api.js';
import { allocationQuery, modelMetaQuery, workflowsQuery } from '../api/queries.js';
import type { Allocation } from '../api/generated/types.gen.js';
import type { ObjectTab } from '../api/types.js';
import { GenericObjectLink } from '../components/generic-object-link.js';
import { StatusBadge } from '../components/status-badge.js';
import { ObjectTabOutlet, mergeTabs, type MergedTab } from '../features/object-tabs.js';
import { Slot } from '../plugins/slots.js';
import { Route as rootRoute } from './root.js';

const MODEL = 'ras.allocation';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children ?? '—'}</dd>
    </div>
  );
}

function TransitionButtons({ allocation }: { allocation: Allocation }) {
  const queryClient = useQueryClient();
  const transitions = allocation.transitions ?? [];

  const perform = useMutation({
    mutationFn: (url: string) =>
      apiRequest<Allocation>(url.replace(/^\/api\//, ''), { method: 'POST' }),
    onSuccess: () => {
      // The transition changed the object's state, which changes both which transitions are
      // offered next and how the row reads in any list behind this page.
      void queryClient.invalidateQueries({ queryKey: [MODEL] });
    },
  });

  if (transitions.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {transitions.map((transition) => (
        <Button
          key={transition.name}
          size="sm"
          variant={transition.target_color === 'danger' ? 'destructive' : 'default'}
          disabled={perform.isPending || !transition.url}
          onClick={() => {
            if (transition.url) {
              perform.mutate(transition.url);
            }
          }}
        >
          {transition.label}
        </Button>
      ))}
      {perform.isError && <span className="text-sm text-destructive">{perform.error.message}</span>}
    </div>
  );
}

function TabBar({
  tabs,
  activeTab,
  allocationId,
}: {
  tabs: MergedTab[];
  activeTab: string | undefined;
  allocationId: number;
}) {
  if (tabs.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-border">
      <Link
        to="/ras/allocations/$id"
        params={{ id: String(allocationId) }}
        className={cn(
          'rounded-t-md px-3 py-2 text-sm',
          activeTab === undefined
            ? 'border-b-2 border-primary font-medium text-foreground'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        Overview
      </Link>
      {tabs.map((tab) =>
        // A tab with no React component is still a real page in the Django UI; linking out to it
        // keeps it reachable rather than pretending it does not exist.
        tab.component === undefined ? (
          <a
            key={tab.id}
            href={tab.legacyUrl ?? '#'}
            className="rounded-t-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
          >
            {tab.label}
            {tab.badge !== null && (
              <Badge variant="secondary" className="ml-2">
                {tab.badge}
              </Badge>
            )}
            <span aria-hidden className="ml-1 text-xs opacity-60">
              ↗
            </span>
          </a>
        ) : (
          <Link
            key={tab.id}
            to="/ras/allocations/$id/$tab"
            params={{ id: String(allocationId), tab: tab.id }}
            className={cn(
              'rounded-t-md px-3 py-2 text-sm',
              activeTab === tab.id
                ? 'border-b-2 border-primary font-medium text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
            {tab.badge !== null && (
              <Badge variant="secondary" className="ml-2">
                {tab.badge}
              </Badge>
            )}
          </Link>
        ),
      )}
    </div>
  );
}

/**
 * The allocation detail page: everything that does not change between tabs.
 *
 * A layout route rather than a component two sibling routes both render. Siblings meant that on a
 * tab URL the parent route was not in the active match at all -- `detailRoute.useParams()` threw
 * "Could not find an active match" -- and that switching tabs remounted the whole page.
 */
function AllocationDetail() {
  const { id } = detailRoute.useParams();
  const activeTab = useChildMatch();
  const navigate = useNavigate();
  const allocationId = Number(id);

  const meta = useQuery(modelMetaQuery(MODEL));
  const workflows = useQuery(workflowsQuery());
  const allocation = useQuery(allocationQuery(allocationId));

  if (allocation.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (allocation.isError || allocation.data === undefined) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not load this allocation</AlertTitle>
        <AlertDescription>
          {allocation.error?.message ?? 'The allocation was not returned.'}
        </AlertDescription>
      </Alert>
    );
  }

  const object = allocation.data;
  const flow = workflows.data?.workflows.find((item) => item.name === 'AllocationStatusFlow');
  const state = flow?.states.find((item) => item.value === object.status);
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
        <Link to="/ras/allocations" className="text-sm text-muted-foreground hover:text-foreground">
          ← {meta.data?.verbose_name_plural ?? 'Allocations'}
        </Link>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{object.display}</h1>
          <p className="text-sm text-muted-foreground">
            {object.description || object.justification}
          </p>
        </div>
        <div className="flex-1" />
        {state !== undefined && <StatusBadge label={state.label} color={state.color} />}
        <Slot name="object.detail.actions" model={MODEL} object={object} />
        {permitted.change === true && (
          <Button variant="outline" size="sm" asChild>
            <a href={`${object.display_url}edit/`}>Edit</a>
          </Button>
        )}
      </div>

      <Slot name="object.detail.alerts" model={MODEL} object={object} />

      <TransitionButtons allocation={object} />

      <Separator />

      <TabBar tabs={tabs} activeTab={activeTab} allocationId={allocationId} />

      {current !== undefined ? (
        <ObjectTabOutlet tab={current} object={object} model={MODEL} />
      ) : activeTab !== undefined ? (
        // A tab in the URL that no longer resolves: a plugin was disabled, or the object stopped
        // qualifying for it. Say so rather than showing the details page under the wrong tab.
        <Alert>
          <AlertTitle>No such tab</AlertTitle>
          <AlertDescription>
            This allocation has no “{activeTab}” tab. It may belong to a plugin that is no longer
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
          onClick={() => void navigate({ to: '/ras/allocations' })}
        >
          Back to the list
        </button>
      </p>
    </div>
  );
}

/** The object's own fields. A tab replaces it; the detail slots surround it. */
function DetailCard({ object }: { object: Allocation }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Details</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Slug">{object.slug}</Field>
          <Field label="Project">{object.project?.display}</Field>
          <Field label="Owner">{object.owner?.display}</Field>
          <Field label="Resource">
            <GenericObjectLink value={object.resource_object} />
          </Field>
          <Field label="Start date">{object.start_date}</Field>
          <Field label="End date">{object.end_date}</Field>
          <Field label="Justification">{object.justification}</Field>
          <Field label="Tags">
            <span className="flex flex-wrap gap-1">
              {(object.tags ?? []).map((tag) => (
                <Badge key={tag.id} variant="outline">
                  {tag.display}
                </Badge>
              ))}
            </span>
          </Field>
        </dl>
      </CardContent>
    </Card>
  );
}

/** The `$tab` segment of the active URL, or undefined when the details page itself is showing. */
function useChildMatch(): string | undefined {
  return useParams({ strict: false }).tab;
}

export const detailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ras/allocations/$id',
  component: AllocationDetail,
});

/**
 * One statically declared child for every tab.
 *
 * The tab is resolved from the registry at render time rather than each becoming its own route,
 * so a plugin adding a tab never has to touch the route tree -- which is what would force
 * `router.update()` after creation and break deep links and match stability.
 *
 * A child of the detail route, not a sibling: a sibling would mean the detail route is not
 * matched on a tab URL, so anything reading its params throws, and every tab switch remounts the
 * page. The layout renders the tab itself, so this child has no component of its own.
 */
export const detailTabRoute = createRoute({
  getParentRoute: () => detailRoute,
  path: '$tab',
});
