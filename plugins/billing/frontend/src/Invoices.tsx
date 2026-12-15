// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
    Button,
    Columns,
    Field,
    Filters,
    FormDialog,
    NativeSelect,
    Nothing,
    PageHeader,
    Pagination,
    Panel,
    StatusBadge,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    formatDate,
    type FieldOption,
    type Paginated,
} from '@coldfront/ui';
import { Link } from '@inertiajs/react';

export interface InvoiceData {
    id: number;
    number: string;
    project: string;
    month: string;
    status: string;
    due_on: string | null;
    total: string;
}

interface Props {
    month: string;
    current: { id: number; name: string; amount: string }[];
    invoices: Paginated<InvoiceData>;
    filters: { status: string };
    statuses: string[];
    /** The months that can be billed, or null for users who may not draft invoices. */
    months: FieldOption[] | null;
}

export default function Invoices({ month, current, invoices, filters, statuses, months }: Props) {
    return (
        <>
            <PageHeader
                title="Invoices"
                context="Drafts for a month are made on the first day of the next one, and sent after a review."
            >
                {months && (
                    <FormDialog
                        trigger={<Button variant="outline">Draft invoices</Button>}
                        title="Draft invoices"
                        submit="Make drafts"
                        description="Projects that already have an invoice for the month are skipped."
                        action="/billing/invoices"
                        method="post"
                    >
                        <Field name="month" label="Month" required>
                            {(control) => <NativeSelect {...control} options={months} />}
                        </Field>
                    </FormDialog>
                )}
            </PageHeader>
            <Columns aside={current.length > 0 && <SoFar month={month} projects={current} />}>
                <Filters action="/billing/invoices">
                    <NativeSelect
                        name="status"
                        aria-label="Status"
                        placeholder="Any status"
                        options={statuses.map((status) => ({
                            value: status,
                            label: status.charAt(0).toUpperCase() + status.slice(1),
                        }))}
                        defaultValue={filters.status}
                    />
                </Filters>
                {invoices.data.length === 0 ? (
                    <Nothing>
                        {filters.status ? 'No invoices match.' : 'There are no invoices for projects you own.'}
                    </Nothing>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Month</TableHead>
                                <TableHead>Project</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Due</TableHead>
                                <TableHead className="text-right">Total</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {invoices.data.map((invoice) => (
                                <TableRow key={invoice.id}>
                                    <TableCell>
                                        <Link
                                            href={`/billing/invoices/${invoice.id}`}
                                            className="text-primary font-medium hover:underline"
                                        >
                                            {invoice.month}
                                        </Link>
                                    </TableCell>
                                    <TableCell>{invoice.project}</TableCell>
                                    <TableCell>
                                        <StatusBadge status={invoice.status} />
                                    </TableCell>
                                    <TableCell className="tabular-nums">
                                        {invoice.due_on && formatDate(invoice.due_on)}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">{invoice.total}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
                <Pagination links={invoices.links} />
            </Columns>
        </>
    );
}

function SoFar({ month, projects }: { month: string; projects: Props['current'] }) {
    return (
        <Panel title={`${month} so far`}>
            <ul className="grid gap-2">
                {projects.map((project) => (
                    <li key={project.id} className="flex justify-between gap-4">
                        <Link href={`/projects/${project.id}`} className="text-primary min-w-0 hover:underline">
                            {project.name}
                        </Link>
                        <span className="tabular-nums">{project.amount}</span>
                    </li>
                ))}
            </ul>
        </Panel>
    );
}
