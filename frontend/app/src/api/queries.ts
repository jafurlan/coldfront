// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { queryOptions } from '@tanstack/react-query';

import {
  navigationRetrieve,
  rasAllocationsList,
  rasAllocationsMetaRetrieve,
  rasAllocationsRetrieve,
  workflowsRetrieve,
} from './generated/sdk.gen.js';
import type { RasAllocationsListData } from './generated/types.gen.js';
import type { ModelMeta, Navigation, Workflows } from './types.js';

type AllocationListQuery = NonNullable<RasAllocationsListData['query']>;

/**
 * Model metadata changes only when the deployment restarts -- it is assembled from registries
 * populated at import time -- so it is cached hard and shared by every screen for that model.
 */
export function modelMetaQuery(model: string) {
  return queryOptions({
    queryKey: ['meta', model],
    staleTime: Infinity,
    queryFn: async (): Promise<ModelMeta> => {
      const { data } = await rasAllocationsMetaRetrieve();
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
