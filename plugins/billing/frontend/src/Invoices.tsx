// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
    Button,
    Field,
    NativeSelect,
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
import { Form, Link } from '@inertiajs/react';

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
            />
            <div className={months ? 'grid items-start gap-4 lg:grid-cols-[1fr_20rem]' : undefined}>
                <div className="min-w-0">
                    <Form action="/billing/invoices" method="get" className="mb-4 flex items-center gap-2">
                        <NativeSelect
                            name="status"
                            aria-label="Status"
                            className="w-40"
                            placeholder="Any status"
                            options={statuses.map((status) => ({
                                value: status,
                                label: status.charAt(0).toUpperCase() + status.slice(1),
                            }))}
                            defaultValue={filters.status}
                        />
                        <Button type="submit" variant="outline">
                            Filter
                        </Button>
                    </Form>
                    <Panel flush>
                        {invoices.data.length === 0 ? (
                            <p className="text-muted-foreground px-4 py-6 text-center">
                                {filters.status ? 'No invoices match.' : 'There are no invoices for projects you own.'}
                            </p>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="px-4">Month</TableHead>
                                        <TableHead>Project</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Due</TableHead>
                                        <TableHead className="px-4 text-right">Total</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {invoices.data.map((invoice) => (
                                        <TableRow key={invoice.id}>
                                            <TableCell className="px-4">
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
                                            <TableCell className="px-4 text-right tabular-nums">
                                                {invoice.total}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </Panel>
                    <Pagination links={invoices.links} />
                </div>
                <div className="min-w-0">
                    {months && (
                        <Panel title="Draft invoices">
                            <Form action="/billing/invoices" method="post" className="grid gap-3">
                                {({ processing, recentlySuccessful }) => (
                                    <>
                                        <Field
                                            name="month"
                                            label="Month"
                                            help="Projects that already have an invoice for the month are skipped."
                                            required
                                        >
                                            {(control) => <NativeSelect {...control} options={months} />}
                                        </Field>
                                        <Button type="submit" variant="outline" disabled={processing}>
                                            Make drafts
                                        </Button>
                                        {recentlySuccessful && <p role="status">The drafts are in the list.</p>}
                                    </>
                                )}
                            </Form>
                        </Panel>
                    )}
                    {current.length > 0 && (
                        <Panel title={`${month} so far`} flush>
                            <ul className="divide-y">
                                {current.map((project) => (
                                    <li key={project.id} className="flex justify-between gap-4 px-4 py-2.5">
                                        <Link
                                            href={`/projects/${project.id}`}
                                            className="text-primary min-w-0 hover:underline"
                                        >
                                            {project.name}
                                        </Link>
                                        <span className="tabular-nums">{project.amount}</span>
                                    </li>
                                ))}
                            </ul>
                        </Panel>
                    )}
                </div>
            </div>
        </>
    );
}
