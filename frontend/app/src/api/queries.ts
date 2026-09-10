// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { queryOptions } from '@tanstack/react-query';

import {
  navigationRetrieve,
  pluginsInstalledList,
  pluginsInstalledRetrieve,
  rasAllocationsList,
  rasAllocationsMetaRetrieve,
  rasAllocationsRetrieve,
  rasProjectInvitesList,
  rasProjectInvitesMetaRetrieve,
  rasProjectUsersList,
  rasProjectUsersMetaRetrieve,
  rasProjectsList,
  rasProjectsMetaRetrieve,
  rasProjectsRetrieve,
  workflowsRetrieve,
} from './generated/sdk.gen.js';
import type {
  RasAllocationsListData,
  RasProjectInvitesListData,
  RasProjectUsersListData,
  RasProjectsListData,
} from './generated/types.gen.js';
import type { ModelMeta, Navigation, Workflows } from './types.js';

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
