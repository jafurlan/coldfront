// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import Notice from '@/ui/notice';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';

interface Group {
    type: string;
    label: string;
    resources: { id: string; name: string; details: string; active: number }[];
}

export default function Index({ groups }: { groups: Group[] }) {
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
