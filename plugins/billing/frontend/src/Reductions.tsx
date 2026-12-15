// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
    Button,
    ConfirmButton,
    Field,
    Input,
    NativeSelect,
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
import { Form, router } from '@inertiajs/react';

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
            <section className="mb-4 grid items-start gap-4 *:min-w-0 lg:grid-cols-[1fr_20rem]">
                <Panel title="Free each month" flush>
                    <List rows={allowances} path="/billing/allowances" empty="Nothing is free." />
                </Panel>
                <Panel title="New allowance">
                    <Form action="/billing/allowances" method="post" resetOnSuccess className="grid gap-3">
                        {({ processing }) => (
                            <>
                                <Field name="resource" label="Resource" required>
                                    {(control) => (
                                        <NativeSelect {...control} placeholder="Choose one" options={resources} />
                                    )}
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
                                    {(control) => (
                                        <NativeSelect {...control} placeholder="Every project" options={projects} />
                                    )}
                                </Field>
                                <Button type="submit" disabled={processing}>
                                    Add allowance
                                </Button>
                            </>
                        )}
                    </Form>
                </Panel>
            </section>
            <section className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1fr_20rem]">
                <div className="min-w-0">
                    <Panel title="Discounts" flush>
                        <List rows={discounts} path="/billing/discounts" empty="There are no discounts." showReason />
                    </Panel>
                    <p className="text-muted-foreground max-w-prose px-4">
                        Each charge gets one discount, after its allowance. One for both the resource and the project
                        wins, then one for the resource, then one for the project, then one for everything.
                    </p>
                </div>
                <Panel title="New discount">
                    <Form action="/billing/discounts" method="post" resetOnSuccess className="grid gap-3">
                        {({ processing }) => (
                            <>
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
                                    {(control) => (
                                        <NativeSelect {...control} placeholder="Every project" options={projects} />
                                    )}
                                </Field>
                                <Button type="submit" disabled={processing}>
                                    Add discount
                                </Button>
                            </>
                        )}
                    </Form>
                </Panel>
            </section>
        </>
    );
}

function List({
    rows,
    path,
    empty,
    showReason,
}: {
    rows: Reduction[];
    path: string;
    empty: string;
    showReason?: boolean;
}) {
    if (rows.length === 0) {
        return <p className="text-muted-foreground px-4 py-6 text-center">{empty}</p>;
    }

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead className="px-4">Amount</TableHead>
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
                        <TableCell className="px-4 font-medium tabular-nums">{row.amount}</TableCell>
                        {showReason && <TableCell className="whitespace-normal">{row.reason}</TableCell>}
                        <TableCell>{row.resource || 'Every resource'}</TableCell>
                        <TableCell>{row.project || 'Every project'}</TableCell>
                        <TableCell className="pr-4 text-right">
                            <ConfirmButton
                                size="sm"
                                label="Delete"
                                confirm="Confirm delete"
                                onConfirm={() => router.delete(`${path}/${row.id}`, { preserveScroll: true })}
                            />
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
