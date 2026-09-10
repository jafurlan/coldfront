// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { queryOptions } from '@tanstack/react-query';

import {
  navigationRetrieve,
  pluginsInstalledList,
  pluginsInstalledRetrieve,
  rasAllocationsFormSchemaRetrieve,
  rasAllocationsFormSubmitCreate,
  rasAllocationsList,
  rasAllocationsMetaRetrieve,
  rasAllocationsObjectFormSchemaRetrieve,
  rasAllocationsObjectFormSubmitUpdate,
  rasAllocationsRetrieve,
  rasProjectInvitesList,
  rasProjectInvitesMetaRetrieve,
  rasProjectUsersList,
  rasProjectUsersMetaRetrieve,
  rasProjectsFormSchemaRetrieve,
  rasProjectsFormSubmitCreate,
  rasProjectsList,
  rasProjectsMetaRetrieve,
  rasProjectsObjectFormSchemaRetrieve,
  rasProjectsObjectFormSubmitUpdate,
  rasProjectsRetrieve,
  workflowsRetrieve,
} from './generated/sdk.gen.js';
import type {
  RasAllocationsListData,
  RasProjectInvitesListData,
  RasProjectUsersListData,
  RasProjectsListData,
} from './generated/types.gen.js';
import type { FormSchema, ModelMeta, Navigation, Workflows } from './types.js';

type AllocationListQuery = NonNullable<RasAllocationsListData['query']>;
type ProjectListQuery = NonNullable<RasProjectsListData['query']>;
type ProjectUserListQuery = NonNullable<RasProjectUsersListData['query']>;
type ProjectInviteListQuery = NonNullable<RasProjectInvitesListData['query']>;

/**
 * The `meta` endpoint for each model the SPA renders.
 *
 * `/meta/` is one action on the shared viewset base, so every model in every app has it -- but
 * hey-api generates a separate function per path, and the path is only known from the model. This
 * is that mapping, and it is the one place a newly ported model has to be named on the data side.
 *
 * A model missing here is a programming error rather than a runtime condition: `modelMetaQuery`
 * is only ever called with a literal from a page that was written against that model.
 */
const META_ENDPOINTS = {
  'ras.allocation': rasAllocationsMetaRetrieve,
  'ras.project': rasProjectsMetaRetrieve,
  'ras.projectuser': rasProjectUsersMetaRetrieve,
  'ras.projectinvite': rasProjectInvitesMetaRetrieve,
} as const;

export type MetaModel = keyof typeof META_ENDPOINTS;

/**
 * Model metadata changes only when the deployment restarts -- it is assembled from registries
 * populated at import time -- so it is cached hard and shared by every screen for that model.
 */
export function modelMetaQuery(model: MetaModel) {
  return queryOptions({
    queryKey: ['meta', model],
    staleTime: Infinity,
    queryFn: async (): Promise<ModelMeta> => {
      const { data } = await META_ENDPOINTS[model]();
      return data as unknown as ModelMeta;
    },
  });
}

export function navigationQuery() {
  return queryOptions({
    queryKey: ['navigation'],
    // Permission-filtered per user, but only changes when permissions do.
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Navigation> => {
      const { data } = await navigationRetrieve();
      return data as unknown as Navigation;
    },
  });
}

export function allocationListQuery(query: AllocationListQuery) {
  return queryOptions({
    queryKey: ['ras.allocation', 'list', query],
    queryFn: async () => {
      const { data } = await rasAllocationsList({ query });
      return data;
    },
  });
}

export function allocationQuery(id: number) {
  return queryOptions({
    queryKey: ['ras.allocation', 'detail', id],
    queryFn: async () => {
      const { data } = await rasAllocationsRetrieve({ path: { id } });
      return data;
    },
  });
}

export function projectListQuery(query: ProjectListQuery) {
  return queryOptions({
    queryKey: ['ras.project', 'list', query],
    queryFn: async () => {
      const { data } = await rasProjectsList({ query });
      return data;
    },
  });
}

export function projectQuery(id: number) {
  return queryOptions({
    queryKey: ['ras.project', 'detail', id],
    queryFn: async () => {
      const { data } = await rasProjectsRetrieve({ path: { id } });
      return data;
    },
  });
}

export function projectUserListQuery(query: ProjectUserListQuery) {
  return queryOptions({
    queryKey: ['ras.projectuser', 'list', query],
    queryFn: async () => {
      const { data } = await rasProjectUsersList({ query });
      return data;
    },
  });
}

export function projectInviteListQuery(query: ProjectInviteListQuery) {
  return queryOptions({
    queryKey: ['ras.projectinvite', 'list', query],
    queryFn: async () => {
      const { data } = await rasProjectInvitesList({ query });
      return data;
    },
  });
}

/**
 * Every plugin this deployment is configured with, running or not.
 *
 * Not paginated and not filtered server-side: the list is bounded by `settings.PLUGINS` and
 * cannot grow at runtime, so the whole of it arrives at once and the page's filter box narrows
 * what is already here.
 */
export function installedPluginsQuery() {
  return queryOptions({
    queryKey: ['plugins', 'installed'],
    // Fixed at startup -- a plugin cannot be added, removed or repaired without a restart.
    staleTime: Infinity,
    queryFn: async () => {
      const { data } = await pluginsInstalledList();
      return data;
    },
  });
}

export function installedPluginQuery(name: string) {
  return queryOptions({
    queryKey: ['plugins', 'installed', name],
    staleTime: Infinity,
    queryFn: async () => {
      const { data } = await pluginsInstalledRetrieve({ path: { name } });
      return data;
    },
  });
}

/**
 * The four calls a model's forms need, for each model whose forms the SPA renders.
 *
 * Separate from META_ENDPOINTS rather than merged into it: every model has `meta`, and a model
 * without an SPA form should not be listed here with four holes in it. Adding a model to this
 * table is what turns its create and edit pages on.
 */
const FORM_ENDPOINTS = {
  'ras.allocation': {
    schema: rasAllocationsFormSchemaRetrieve,
    objectSchema: rasAllocationsObjectFormSchemaRetrieve,
    submit: rasAllocationsFormSubmitCreate,
    objectSubmit: rasAllocationsObjectFormSubmitUpdate,
  },
  'ras.project': {
    schema: rasProjectsFormSchemaRetrieve,
    objectSchema: rasProjectsObjectFormSchemaRetrieve,
    submit: rasProjectsFormSubmitCreate,
    objectSubmit: rasProjectsObjectFormSubmitUpdate,
  },
} as const;

export type FormModel = keyof typeof FORM_ENDPOINTS;

export interface FormSchemaRequest {
  model: FormModel;
  /** Which registered view's form. Defaults to `add`, or `edit` when an object is named. */
  view?: string;
  objectId?: number;
  /**
   * The form's current values, sent back so the server can rebuild the dynamic fields. This is
   * the same round trip HTMX makes when a field that `reloads` changes.
   */
  values?: Record<string, string>;
}

export function formSchemaQuery({ model, view, objectId, values }: FormSchemaRequest) {
  const query = { ...values, ...(view === undefined ? {} : { view }) };

  return queryOptions({
    // `values` is part of the key: a different resource selection is a different form, and
    // serving the previous one from cache would show fields that no longer apply.
    queryKey: ['form-schema', model, view ?? null, objectId ?? null, query],
    // The answer depends on the deployment's custom fields and the user's permissions, neither of
    // which changes mid-session, but the values do -- so this is cheap to refetch and never stale
    // for the wrong reason.
    staleTime: 60_000,
    queryFn: async (): Promise<FormSchema> => {
      const endpoints = FORM_ENDPOINTS[model];
      const { data } =
        objectId === undefined
          ? await endpoints.schema({ query })
          : await endpoints.objectSchema({ path: { id: objectId }, query });
      return data as unknown as FormSchema;
    },
  });
}

/** Submit a form payload. Resolves to the saved object as every other endpoint returns it. */
export async function submitForm(
  model: FormModel,
  body: Record<string, unknown>,
  { view, objectId }: { view?: string; objectId?: number } = {},
): Promise<Record<string, unknown>> {
  const endpoints = FORM_ENDPOINTS[model];
  const query = view === undefined ? {} : { view };

  const { data } =
    objectId === undefined
      ? await endpoints.submit({ body, query })
      : await endpoints.objectSubmit({ path: { id: objectId }, body, query });

  return data as unknown as Record<string, unknown>;
}

/**
 * The shape of every workflow: states, their labels and colours, and the transitions between
 * them. It varies with neither object nor user, so it is fetched once and kept.
 */
export function workflowsQuery() {
  return queryOptions({
    queryKey: ['workflows'],
    staleTime: Infinity,
    queryFn: async (): Promise<Workflows> => {
      const { data } = await workflowsRetrieve();
      return data as unknown as Workflows;
    },
  });
}
