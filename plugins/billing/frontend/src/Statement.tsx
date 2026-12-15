// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
    PageHeader,
    Panel,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@coldfront/ui';
import { Link } from '@inertiajs/react';

interface Props {
    statement: { month: string; project: string; total: string };
    projectId: number;
    costCenters: {
        name: string;
        total: string;
        lines: {
            id: number;
            allocation_id: number;
            resource: string;
            quantity: string;
            price: string;
            amount: string;
        }[];
    }[];
}

export default function Statement({ statement, projectId, costCenters }: Props) {
    return (
        <>
            <PageHeader
                title={`Statement for ${statement.month}`}
                context={
                    <Link href={`/projects/${projectId}`} className="text-primary hover:underline">
                        {statement.project}
                    </Link>
                }
            />
            {costCenters.map((center) => (
                <Panel key={center.name} title={center.name ? `Cost center ${center.name}` : 'No cost center'} flush>
                    <Table className="sm:table-fixed">
                        <TableHeader>
                            <TableRow>
                                <TableHead className="px-4">Resource</TableHead>
                                <TableHead>Used</TableHead>
                                <TableHead>Rate</TableHead>
                                <TableHead className="px-4 text-right">Amount</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {center.lines.map((line) => (
                                <TableRow key={line.id}>
                                    <TableCell className="px-4">
                                        <Link
                                            href={`/allocations/${line.allocation_id}`}
                                            className="text-primary font-medium hover:underline"
                                        >
                                            {line.resource}
                                        </Link>
                                    </TableCell>
                                    <TableCell className="tabular-nums">{line.quantity}</TableCell>
                                    <TableCell className="tabular-nums">{line.price}</TableCell>
                                    <TableCell className="px-4 text-right tabular-nums">{line.amount}</TableCell>
                                </TableRow>
                            ))}
                            <TableRow>
                                <TableCell colSpan={3} className="px-4">
                                    Subtotal
                                </TableCell>
                                <TableCell className="px-4 text-right font-medium tabular-nums">
                                    {center.total}
                                </TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                </Panel>
            ))}
            <p className="flex justify-between px-4 text-base font-semibold">
                Total <span className="tabular-nums">{statement.total}</span>
            </p>
        </>
    );
}
