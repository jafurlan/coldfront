// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The allocation detail page's Storage Quota tab.
 *
 * In-tree, but registered through exactly the path an external plugin uses: `registerObjectTab`
 * is what `host.objectTabs.add` commits into. If this tab works, a plugin's tab works, because
 * there is no second mechanism for the host to accidentally rely on.
 *
 * Replaces `AllocationStorageQuotaView` and `storage/allocation/storage_quota.html`. The server
 * still decides whether the tab appears at all -- `ViewTab.visible` runs per object and per user,
 * and the resolved list arrives on the allocation.
 */

import { useQuery } from '@tanstack/react-query';
import { Badge, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@coldfront/ui';
import { queryOptions } from '@tanstack/react-query';

import { storageQuotasList } from '../../api/generated/sdk.gen.js';
import type { StorageQuota } from '../../api/generated/types.gen.js';
import { registerObjectTab, type ObjectTabContext } from '../object-tabs.js';

const MODEL = 'ras.allocation';

/** Bytes as the operator reads them. Storage quotas are quoted in powers of two, not ten. */
function formatBytes(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return '—';
  }
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${unit === 0 ? size : size.toFixed(1)} ${units[unit]}`;
}

function formatCount(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : value.toLocaleString();
}

function quotaQuery(allocationId: number) {
  return queryOptions({
    queryKey: ['storage.storagequota', 'for-allocation', allocationId],
    queryFn: async () => {
      const { data } = await storageQuotasList({
        query: { allocation_id: allocationId, limit: 1 },
      });
      return data?.results?.[0] ?? null;
    },
  });
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** A limit alongside what is actually used, which is the only reading that answers a question. */
function Usage({
  used,
  soft,
  hard,
  format,
}: {
  used: number | null | undefined;
  soft: number | null | undefined;
  hard: number | null | undefined;
  format: (value: number | null | undefined) => string;
}) {
  const ratio = used != null && hard != null && hard > 0 ? used / hard : null;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2">
        <span className="text-lg font-medium tabular-nums">{format(used)}</span>
        <span className="text-sm text-muted-foreground">of {format(hard)}</span>
        {ratio !== null && (
          <Badge variant={ratio >= 1 ? 'destructive' : ratio >= 0.9 ? 'warning' : 'secondary'}>
            {Math.round(ratio * 100)}%
          </Badge>
        )}
      </div>
      {soft != null && <p className="text-xs text-muted-foreground">Soft limit {format(soft)}</p>}
    </div>
  );
}

function QuotaDetails({ quota }: { quota: StorageQuota }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Usage</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div>
            <p className="mb-1 text-xs text-muted-foreground">Space</p>
            <Usage
              used={quota.used}
              soft={quota.soft_limit_bytes}
              hard={quota.hard_limit_bytes}
              format={formatBytes}
            />
          </div>
          <div>
            <p className="mb-1 text-xs text-muted-foreground">Files</p>
            <Usage
              used={quota.used_files}
              soft={quota.soft_limit_files}
              hard={quota.hard_limit_files}
              format={formatCount}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Quota</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
            <Field label="Storage resource">{quota.storage?.display ?? '—'}</Field>
            <Field label="Path">
              <code className="text-xs">{quota.path}</code>
            </Field>
            <Field label="Owning user">{quota.owning_user?.display ?? '—'}</Field>
            <Field label="Owning group">{quota.owning_group?.display ?? '—'}</Field>
            <Field label="Share type">{quota.share_type ?? '—'}</Field>
            <Field label="Path mode">
              {quota.path_mode === undefined ? '—' : quota.path_mode.toString(8).padStart(4, '0')}
            </Field>
            <Field label="Clusters">
              {quota.clusters === undefined || quota.clusters.length === 0
                ? 'All clusters of storage resource'
                : quota.clusters.map((cluster) => cluster.display).join(', ')}
            </Field>
            <Field label="Snapshot policy">{quota.snapshot_policy?.display ?? 'None'}</Field>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

function StorageQuotaTab({ object }: ObjectTabContext<{ id: number }>) {
  const quota = useQuery(quotaQuery(object.id));

  if (quota.isPending) {
    return <Skeleton className="h-64 w-full" />;
  }

  if (quota.isError) {
    // The tab only renders because the server said this allocation has a quota, so a failure
    // here is a request problem rather than an empty state.
    return <p className="text-sm text-muted-foreground">The storage quota could not be loaded.</p>;
  }

  if (quota.data == null) {
    return <p className="text-sm text-muted-foreground">This allocation has no storage quota.</p>;
  }

  return <QuotaDetails quota={quota.data} />;
}

export function registerStorageTabs(): void {
  registerObjectTab<{ id: number }>({
    id: 'storage-quota',
    model: MODEL,
    // Matches ViewTab(label=_("Storage Quota"), weight=100) on AllocationStorageQuotaView, so the
    // React tab replaces the Python one in place rather than appearing beside it.
    label: 'Storage Quota',
    weight: 100,
    component: StorageQuotaTab,
  });
}
