// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
    Button,
    Comments,
    ConfirmButton,
    Field,
    FormDialog,
    Input,
    NativeSelect,
    Nothing,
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
    formatDate,
    type Discussion,
} from '@coldfront/ui';
import { Link, router } from '@inertiajs/react';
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
        <div className="max-w-4xl">
            <PageHeader
                title={`Invoice ${invoice.number}`}
                trail={[{ label: 'Invoices', href: '/billing/invoices' }]}
                status={<StatusBadge status={invoice.status} />}
                context={
                    <div className="print:hidden">
                        <Tags discussion={discussion} />
                    </div>
                }
            >
                <Button variant="ghost" onClick={() => window.print()}>
                    Print or save as PDF
                </Button>
                {canManage && open && <VoidInvoice invoice={invoice} />}
                {canManage && (invoice.status === 'draft' ? <Review {...props} /> : open && <Payment {...props} />)}
            </PageHeader>
            {voidReason && <Notice title="This invoice is void" message={voidReason} />}
            {canManage && invoice.status === 'draft' && (
                <Notice
                    title="Only administrators see this draft"
                    message="Recalculate it after you change rates, allowances or discounts. Sending it fixes the amounts."
                />
            )}
            <Facts {...props} />
            {costCenters.length === 0 && <Nothing>Nothing is charged for this month.</Nothing>}
            {costCenters.map((center) => (
                <Panel key={center.name} title={center.name ? `Cost center ${center.name}` : 'No cost center'}>
                    <Lines lines={center.lines} total={center.total} />
                </Panel>
            ))}
            <p className="border-foreground mb-12 flex justify-between border-t-2 pt-3 text-xl font-semibold">
                Total <span className="tabular-nums">{invoice.total}</span>
            </p>
            <Comments discussion={discussion} />
        </div>
    );
}

function Facts({ invoice, projectId, owner, issuedOn, paidOn, method, reference }: Props) {
    const facts = [
        {
            label: 'Project',
            value: (
                <Link href={`/projects/${projectId}`} className="text-primary hover:underline">
                    {invoice.project}
                </Link>
            ),
        },
        { label: 'For', value: invoice.month },
        { label: 'Billed to', value: owner },
        { label: 'Sent', value: issuedOn && formatDate(issuedOn) },
        { label: 'Due', value: invoice.due_on && formatDate(invoice.due_on) },
        { label: 'Paid', value: paidOn && formatDate(paidOn) },
        { label: 'Payment', value: [method, reference].filter(Boolean).join(', ') },
    ].filter((fact) => fact.value);

    return (
        <dl className="mb-10 flex flex-wrap gap-x-10 gap-y-4">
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
                    <TableHead>Resource</TableHead>
                    <TableHead>Used</TableHead>
                    <TableHead>Rate</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {lines.map((line) => (
                    <TableRow key={line.id}>
                        {line.kind === 'charge' ? (
                            <TableCell>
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
                                className="pl-5! whitespace-normal"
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
                        <TableCell className="text-right tabular-nums">{line.amount}</TableCell>
                    </TableRow>
                ))}
                <TableRow>
                    <TableCell colSpan={3}>Subtotal</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{total}</TableCell>
                </TableRow>
            </TableBody>
        </Table>
    );
}

function Review({ invoice, owner }: Props) {
    const path = `/billing/invoices/${invoice.id}`;

    return (
        <>
            <Button variant="outline" onClick={() => router.put(`${path}/lines`, undefined, { preserveScroll: true })}>
                Recalculate
            </Button>
            <ConfirmButton
                variant="default"
                label="Send invoice"
                question={`Send ${invoice.number} to ${owner}?`}
                consequence={`They get an email about ${invoice.total} for ${invoice.month}. The amounts can't change after that.`}
                onConfirm={() => router.put(`${path}/status`, { status: 'sent' }, { preserveScroll: true })}
            />
        </>
    );
}

function Payment({ invoice, methods, today }: Props) {
    return (
        <FormDialog
            trigger={<Button>Record payment</Button>}
            title="Record payment"
            description={`Marks ${invoice.number} as paid in full, ${invoice.total}.`}
            action={`/billing/invoices/${invoice.id}/status`}
            method="put"
            transform={(data) => ({ ...data, status: 'paid' })}
        >
            <Field name="paid_on" label="Payment date" required>
                {(control) => <Input {...control} type="date" max={today} defaultValue={today} />}
            </Field>
            <Field name="method" label="Method" required>
                {(control) => (
                    <NativeSelect {...control} options={methods.map((method) => ({ value: method, label: method }))} />
                )}
            </Field>
            <Field name="reference" label="Reference">
                {(control) => <Input {...control} />}
            </Field>
        </FormDialog>
    );
}

function VoidInvoice({ invoice }: Pick<Props, 'invoice'>) {
    return (
        <FormDialog
            trigger={<Button variant="outline">Void</Button>}
            title={`Void ${invoice.number}`}
            submit="Void invoice"
            destructive
            description="No one has to pay it. You can draft the month again afterward."
            action={`/billing/invoices/${invoice.id}/status`}
            method="put"
            transform={(data) => ({ ...data, status: 'void' })}
        >
            <Field name="reason" label="Reason" help="The owner sees this if the invoice was sent." required>
                {(control) => <Input {...control} />}
            </Field>
        </FormDialog>
    );
}
