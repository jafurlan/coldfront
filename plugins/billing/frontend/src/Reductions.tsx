// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
    Button,
    ConfirmButton,
    Field,
    FormDialog,
    Input,
    NativeSelect,
    Nothing,
    PageHeader,
    Panel,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    type FieldOption,
} from '@coldfront/ui';
import { router } from '@inertiajs/react';

interface Reduction {
    id: number;
    amount: string;
    resource: string;
    project: string;
    reason: string;
}

interface Props {
    allowances: Reduction[];
    discounts: Reduction[];
    resources: FieldOption[];
    projects: FieldOption[];
}

export default function Reductions({ allowances, discounts, resources, projects }: Props) {
    return (
        <>
            <PageHeader
                title="Allowances and discounts"
                context="Changes apply to drafts that you recalculate and to later invoices, not to sent ones."
            />
            <Panel
                title="Free each month"
                action={
                    <FormDialog
                        trigger={
                            <Button size="sm" variant="outline">
                                New allowance
                            </Button>
                        }
                        title="New allowance"
                        submit="Add allowance"
                        description="Allowances for the same resource add up."
                        action="/billing/allowances"
                        method="post"
                    >
                        <Field name="resource" label="Resource" required>
                            {(control) => <NativeSelect {...control} placeholder="Choose one" options={resources} />}
                        </Field>
                        <Field
                            name="quantity"
                            label="Free each month"
                            help="A size such as 1 TB, or a number of CPU hours."
                            required
                        >
                            {(control) => <Input {...control} />}
                        </Field>
                        <Field name="project_id" label="Project">
                            {(control) => <NativeSelect {...control} placeholder="Every project" options={projects} />}
                        </Field>
                    </FormDialog>
                }
            >
                <List rows={allowances} path="/billing/allowances" kind="allowance" empty="Nothing is free." />
            </Panel>
            <Panel
                title="Discounts"
                action={
                    <FormDialog
                        trigger={
                            <Button size="sm" variant="outline">
                                New discount
                            </Button>
                        }
                        title="New discount"
                        submit="Add discount"
                        description="Each charge gets one discount, after its allowance."
                        action="/billing/discounts"
                        method="post"
                    >
                        <Field name="reason" label="Reason" help="Shown on the invoice." required>
                            {(control) => <Input {...control} />}
                        </Field>
                        <div className="grid grid-cols-2 gap-3">
                            <Field name="percent" label="Percent">
                                {(control) => <Input {...control} inputMode="numeric" />}
                            </Field>
                            <Field name="amount.dollars" label="Or dollars">
                                {(control) => <Input {...control} inputMode="decimal" />}
                            </Field>
                        </div>
                        <Field name="resource" id="discount-resource" label="Resource">
                            {(control) => (
                                <NativeSelect {...control} placeholder="Every resource" options={resources} />
                            )}
                        </Field>
                        <Field name="project_id" id="discount-project" label="Project">
                            {(control) => <NativeSelect {...control} placeholder="Every project" options={projects} />}
                        </Field>
                    </FormDialog>
                }
            >
                <List
                    rows={discounts}
                    path="/billing/discounts"
                    kind="discount"
                    empty="There are no discounts."
                    showReason
                />
                <p className="text-muted-foreground mt-3 max-w-prose">
                    The most specific discount wins: first one for both the resource and the project, then one for the
                    resource, then one for the project, then one for everything.
                </p>
            </Panel>
        </>
    );
}

function List({
    rows,
    path,
    kind,
    empty,
    showReason,
}: {
    rows: Reduction[];
    path: string;
    kind: string;
    empty: string;
    showReason?: boolean;
}) {
    if (rows.length === 0) {
        return <Nothing>{empty}</Nothing>;
    }

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Amount</TableHead>
                    {showReason && <TableHead>Reason</TableHead>}
                    <TableHead>Resource</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead>
                        <span className="sr-only">Actions</span>
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map((row) => (
                    <TableRow key={row.id}>
                        <TableCell className="font-medium tabular-nums">{row.amount}</TableCell>
                        {showReason && <TableCell className="whitespace-normal">{row.reason}</TableCell>}
                        <TableCell>{row.resource || 'Every resource'}</TableCell>
                        <TableCell>{row.project || 'Every project'}</TableCell>
                        <TableCell className="text-right">
                            <ConfirmButton
                                size="sm"
                                variant="ghost"
                                label="Delete"
                                question={`Delete the ${kind} of ${row.amount}?`}
                                consequence="Invoices that were sent keep it. Drafts lose it when you recalculate them."
                                onConfirm={() => router.delete(`${path}/${row.id}`, { preserveScroll: true })}
                            />
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
