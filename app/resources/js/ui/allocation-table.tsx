// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { axisFor } from '@/lib/terms';
import type { AllocationRow } from '@/types';
import EndDate from '@/ui/end-date';
import Nothing from '@/ui/nothing';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';
import StatusBadge from '@/ui/status-badge';
import { TagList } from '@/ui/tags';
import TermBar, { TermAxis } from '@/ui/term-bar';

/** Allocations against a shared calendar, with a line for today across all of them. */
export default function AllocationTable<T extends AllocationRow>({
    allocations,
    showProject,
    empty,
    children,
}: {
    allocations: T[];
    showProject?: boolean;
    empty: ReactNode;
    /** What an extra column at the end shows. */
    children?: (allocation: T) => ReactNode;
}) {
    if (allocations.length === 0) {
        return <Nothing>{empty}</Nothing>;
    }
    const axis = axisFor(allocations);

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Resource</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden w-2/5 p-0 md:table-cell">
                        <span className="sr-only">Term</span>
                        <TermAxis axis={axis} />
                    </TableHead>
                    <TableHead className="pl-5">Ends</TableHead>
                    {children && (
                        <TableHead>
                            <span className="sr-only">Actions</span>
                        </TableHead>
                    )}
                </TableRow>
            </TableHeader>
            <TableBody>
                {allocations.map((allocation) => (
                    <TableRow key={allocation.id}>
                        <TableCell className="whitespace-normal">
                            <Link
                                href={`/allocations/${allocation.id}`}
                                className="text-primary font-medium hover:underline"
                            >
                                {allocation.resource}
                            </Link>{' '}
                            <span className="text-muted-foreground">{allocation.resource_type}</span>
                            {showProject && <p>{allocation.project}</p>}
                            <TagList tags={allocation.tags} />
                        </TableCell>
                        <TableCell>
                            <StatusBadge status={allocation.status} />
                        </TableCell>
                        <TableCell className="relative hidden h-14 p-0 md:table-cell">
                            <TermBar allocation={allocation} axis={axis} />
                        </TableCell>
                        <TableCell className="pl-5 tabular-nums">
                            <EndDate date={allocation.ends_on} status={allocation.status} />
                        </TableCell>
                        {children && <TableCell className="text-right">{children(allocation)}</TableCell>}
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
