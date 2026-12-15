// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
    Button,
    Comments,
    Field,
    Input,
    NativeSelect,
    Notice,
    PageHeader,
    Panel,
    StatusBadge,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    Tags,
    cn,
    formatDate,
    type Discussion,
} from '@coldfront/ui';
import { Form, Link, router } from '@inertiajs/react';
import type { InvoiceData } from './Invoices';

interface Line {
    id: number;
    allocation_id: number;
    kind: 'charge' | 'allowance' | 'discount';
    resource: string;
    description: string;
    quantity: string;
    price: string;
    amount: string;
}

interface Props {
    invoice: InvoiceData;
    projectId: number;
    owner: string;
    costCenters: { name: string; total: string; lines: Line[] }[];
    issuedOn: string | null;
    paidOn: string | null;
    method: string | null;
    reference: string | null;
    voidReason: string | null;
    methods: string[];
    today: string;
    canManage: boolean;
    discussion: Discussion;
}

export default function Invoice(props: Props) {
    const { invoice, costCenters, canManage, discussion, voidReason } = props;
    const open = ['draft', 'sent', 'overdue'].includes(invoice.status);

    return (
        <>
            <PageHeader
                title={`Invoice ${invoice.number}`}
                context={
                    <div className="grid gap-1.5">
                        <span className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={invoice.status} />
                            <Link href={`/projects/${props.projectId}`} className="text-primary hover:underline">
                                {invoice.project}
                            </Link>
                        </span>
                        <div className="print:hidden">
                            <Tags discussion={discussion} />
                        </div>
                    </div>
                }
            >
                <Button variant="outline" className="print:hidden" onClick={() => window.print()}>
                    Print or save as PDF
                </Button>
            </PageHeader>
            {voidReason && <Notice title="This invoice is void" message={voidReason} />}
            <div
                className={cn(canManage && open && 'grid items-start gap-4 lg:grid-cols-[1fr_20rem] print:grid-cols-1')}
            >
                <div className="min-w-0">
                    <Facts {...props} />
                    {costCenters.length === 0 && (
                        <Panel>
                            <p className="text-muted-foreground">Nothing is charged for this month.</p>
                        </Panel>
                    )}
                    {costCenters.map((center) => (
                        <Panel
                            key={center.name}
                            title={center.name ? `Cost center ${center.name}` : 'No cost center'}
                            flush
                        >
                            <Lines lines={center.lines} total={center.total} />
                        </Panel>
                    ))}
                    <p className="mb-6 flex justify-between px-4 text-base font-semibold">
                        Total <span className="tabular-nums">{invoice.total}</span>
                    </p>
                    <Comments discussion={discussion} />
                </div>
                {canManage && open && (
                    <div className="min-w-0 print:hidden">
                        {invoice.status === 'draft' ? <Review {...props} /> : <Payment {...props} />}
                        <VoidInvoice id={invoice.id} />
                    </div>
                )}
            </div>
        </>
    );
}

function Facts({ invoice, owner, issuedOn, paidOn, method, reference }: Props) {
    const facts = [
        { label: 'For', value: invoice.month },
        { label: 'Billed to', value: owner },
        { label: 'Sent', value: issuedOn && formatDate(issuedOn) },
        { label: 'Due', value: invoice.due_on && formatDate(invoice.due_on) },
        { label: 'Paid', value: paidOn && formatDate(paidOn) },
        { label: 'Payment', value: [method, reference].filter(Boolean).join(', ') },
    ].filter((fact) => fact.value);

    return (
        <dl className="mb-5 flex flex-wrap gap-x-10 gap-y-3 px-4">
            {facts.map((fact) => (
                <div key={fact.label}>
                    <dt className="text-muted-foreground text-xs">{fact.label}</dt>
                    <dd>{fact.value}</dd>
                </div>
            ))}
        </dl>
    );
}

function Lines({ lines, total }: { lines: Line[]; total: string }) {
    return (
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
                {lines.map((line) => (
                    <TableRow key={line.id}>
                        {line.kind === 'charge' ? (
                            <TableCell className="px-4">
                                <Link
                                    href={`/allocations/${line.allocation_id}`}
                                    className="text-primary font-medium hover:underline"
                                >
                                    {line.resource}
                                </Link>
                            </TableCell>
                        ) : (
                            <TableCell
                                colSpan={line.kind === 'discount' ? 3 : undefined}
                                className="px-4 pl-8 whitespace-normal"
                            >
                                {line.kind === 'allowance' ? 'Free allowance' : `Discount: ${line.description}`}
                            </TableCell>
                        )}
                        {line.kind !== 'discount' && (
                            <>
                                <TableCell className="tabular-nums">{line.quantity}</TableCell>
                                <TableCell className="tabular-nums">{line.kind === 'charge' && line.price}</TableCell>
                            </>
                        )}
                        <TableCell className="px-4 text-right tabular-nums">{line.amount}</TableCell>
                    </TableRow>
                ))}
                <TableRow>
                    <TableCell colSpan={3} className="px-4">
                        Subtotal
                    </TableCell>
                    <TableCell className="px-4 text-right font-medium tabular-nums">{total}</TableCell>
                </TableRow>
            </TableBody>
        </Table>
    );
}

function Review({ invoice, owner }: Props) {
    const path = `/billing/invoices/${invoice.id}`;

    return (
        <Panel title="Review">
            <p className="mb-3">Only administrators see a draft. Sending it emails {owner} and fixes the amounts.</p>
            <div className="flex flex-wrap gap-2">
                <Button onClick={() => router.put(`${path}/status`, { status: 'sent' }, { preserveScroll: true })}>
                    Send invoice
                </Button>
                <Button
                    variant="outline"
                    onClick={() => router.put(`${path}/lines`, undefined, { preserveScroll: true })}
                >
                    Recalculate
                </Button>
            </div>
        </Panel>
    );
}

function Payment({ invoice, methods, today }: Props) {
    return (
        <Panel title="Record payment">
            <Form
                action={`/billing/invoices/${invoice.id}/status`}
                method="put"
                transform={(data) => ({ ...data, status: 'paid' })}
                options={{ preserveScroll: true }}
                className="grid gap-3"
            >
                {({ processing }) => (
                    <>
                        <Field name="paid_on" label="Payment date" required>
                            {(control) => <Input {...control} type="date" max={today} defaultValue={today} />}
                        </Field>
                        <Field name="method" label="Method" required>
                            {(control) => (
                                <NativeSelect
                                    {...control}
                                    options={methods.map((method) => ({ value: method, label: method }))}
                                />
                            )}
                        </Field>
                        <Field name="reference" label="Reference">
                            {(control) => <Input {...control} />}
                        </Field>
                        <Button type="submit" disabled={processing}>
                            Record {invoice.total} as paid
                        </Button>
                    </>
                )}
            </Form>
        </Panel>
    );
}

function VoidInvoice({ id }: { id: number }) {
    return (
        <Panel title="Void invoice">
            <Form
                action={`/billing/invoices/${id}/status`}
                method="put"
                transform={(data) => ({ ...data, status: 'void' })}
                options={{ preserveScroll: true }}
                className="grid gap-3"
            >
                {({ processing }) => (
                    <>
                        <Field name="reason" label="Reason" help="You can draft the month again afterward." required>
                            {(control) => <Input {...control} />}
                        </Field>
                        <Button type="submit" variant="outline" disabled={processing}>
                            Void invoice
                        </Button>
                    </>
                )}
            </Form>
        </Panel>
    );
}
