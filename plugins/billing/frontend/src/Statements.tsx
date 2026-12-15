// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
    PageHeader,
    Pagination,
    Panel,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    type Paginated,
} from '@coldfront/ui';
import { Link } from '@inertiajs/react';

interface Props {
    month: string;
    current: { id: number; name: string; amount: string }[];
    statements: Paginated<{ id: number; project: string; month: string; total: string }>;
}

export default function Statements({ month, current, statements }: Props) {
    return (
        <>
            <PageHeader title="Statements" context="Statements for a month are issued on the first day of the next one." />
            {current.length > 0 && (
                <Panel title={`${month} so far`} flush>
                    <ul className="divide-y">
                        {current.map((project) => (
                            <li key={project.id} className="flex justify-between gap-4 px-4 py-2.5">
                                <Link href={`/projects/${project.id}`} className="text-primary hover:underline">
                                    {project.name}
                                </Link>
                                <span className="tabular-nums">{project.amount}</span>
                            </li>
                        ))}
                    </ul>
                </Panel>
            )}
            <Panel title="Issued" flush>
                {statements.data.length === 0 ? (
                    <p className="text-muted-foreground px-4 py-6 text-center">
                        There are no statements for projects you own.
                    </p>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="px-4">Month</TableHead>
                                <TableHead>Project</TableHead>
                                <TableHead className="px-4 text-right">Total</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {statements.data.map((statement) => (
                                <TableRow key={statement.id}>
                                    <TableCell className="px-4">
                                        <Link
                                            href={`/billing/statements/${statement.id}`}
                                            className="text-primary font-medium hover:underline"
                                        >
                                            {statement.month}
                                        </Link>
                                    </TableCell>
                                    <TableCell>{statement.project}</TableCell>
                                    <TableCell className="px-4 text-right tabular-nums">{statement.total}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </Panel>
            <Pagination links={statements.links} />
        </>
    );
}
