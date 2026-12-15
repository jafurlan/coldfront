// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, router, usePage } from '@inertiajs/react';
import type { SharedProps, Tenant } from '@/types';
import Notice from '@/ui/notice';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';
import TenantSelect from '@/ui/tenant-select';

interface Group {
    type: string;
    label: string;
    resources: Resource[];
}

interface Resource {
    id: number;
    name: string;
    details: string;
    active: number;
    tenant_id: number | null;
}

export default function Index({ groups, tenants }: { groups: Group[]; tenants: Tenant[] }) {
    return (
        <>
            <PageHeader title="Resources" context="Everything you can request for a project." />
            {groups.length === 0 && (
                <Notice title="There is nothing to request" message="No installed plugin offers resources." />
            )}
            {groups.map((group) => (
                <Panel key={group.type} title={group.label} flush>
                    {group.resources.length === 0 ? (
                        <p className="text-muted-foreground px-4 py-6 text-center">None are available right now.</p>
                    ) : (
                        <Table className="table-fixed">
                            <TableHeader className="sr-only">
                                <TableRow>
                                    <TableHead>Name</TableHead>
                                    <TableHead>Your active allocations</TableHead>
                                    <TableHead>Request</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {group.resources.map((resource) => (
                                    <TableRow key={resource.id}>
                                        <TableCell className="px-4 whitespace-normal">
                                            <p className="font-medium">{resource.name}</p>
                                            <p className="text-muted-foreground">{resource.details}</p>
                                            <Reservation type={group.type} resource={resource} tenants={tenants} />
                                        </TableCell>
                                        <TableCell className="text-muted-foreground w-24 text-right tabular-nums sm:w-40">
                                            {resource.active > 0 && `${resource.active} active`}
                                        </TableCell>
                                        <TableCell className="w-28 pr-4 text-right">
                                            <Button size="sm" variant="outline" asChild>
                                                <Link
                                                    href={`/allocations/create?type=${group.type}&resource=${resource.id}`}
                                                    aria-label={`Request ${resource.name}`}
                                                >
                                                    Request
                                                </Link>
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </Panel>
            ))}
        </>
    );
}

/** Says who a resource is reserved for, and lets administrators change it. */
function Reservation({ type, resource, tenants }: { type: string; resource: Resource; tenants: Tenant[] }) {
    const { user } = usePage<SharedProps>().props;

    if (user?.is_admin && tenants.length > 0) {
        return (
            <TenantSelect
                aria-label={`Who may request ${resource.name}`}
                className="mt-1.5 h-8 max-w-72"
                placeholder="Any project may request this"
                tenants={tenants}
                value={String(resource.tenant_id ?? '')}
                onChange={(event) =>
                    router.put(
                        `/resources/${type}/${resource.id}/tenant`,
                        { tenant_id: event.target.value },
                        { preserveScroll: true },
                    )
                }
            />
        );
    }
    const tenant = tenants.find((candidate) => candidate.id === resource.tenant_id);

    return tenant ? <p>Reserved for projects in {tenant.path}</p> : null;
}
