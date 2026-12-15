// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import type { AllocationRow } from '@/types';
import EndDate from '@/ui/end-date';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';
import StatusBadge from '@/ui/status-badge';
import { TagList } from '@/ui/tags';

export default function AllocationTable({
    allocations,
    showProject,
    empty,
}: {
    allocations: AllocationRow[];
    showProject?: boolean;
    empty: string;
}) {
    if (allocations.length === 0) {
        return <p className="text-muted-foreground px-4 py-6 text-center">{empty}</p>;
    }

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead className="px-4">Resource</TableHead>
                    {showProject && <TableHead>Project</TableHead>}
                    <TableHead>Status</TableHead>
                    <TableHead>Ends</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {allocations.map((allocation) => (
                    <TableRow key={allocation.id}>
                        <TableCell className="px-4">
                            <Link
                                href={`/allocations/${allocation.id}`}
                                className="text-primary font-medium hover:underline"
                            >
                                {allocation.resource}
                            </Link>
                            <span className="text-muted-foreground ml-2">{allocation.resource_type}</span>
                            <TagList tags={allocation.tags} />
                        </TableCell>
                        {showProject && <TableCell>{allocation.project}</TableCell>}
                        <TableCell>
                            <StatusBadge status={allocation.status} />
                        </TableCell>
                        <TableCell className="tabular-nums">
                            <EndDate date={allocation.ends_on} status={allocation.status} />
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
