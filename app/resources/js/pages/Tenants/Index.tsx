// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link } from '@inertiajs/react';
import type { Tenant } from '@/types';
import Field from '@/ui/field';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';
import TenantSelect from '@/ui/tenant-select';

export default function Index({ tenants }: { tenants: Tenant[] }) {
    return (
        <>
            <PageHeader
                title="Tenants"
                context="The parts of your organization. A tenant's managers see every project in it and below it."
            />
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
                <Panel flush>
                    {tenants.length === 0 ? (
                        <p className="text-muted-foreground px-4 py-6 text-center">There are no tenants.</p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="px-4">Name</TableHead>
                                    <TableHead>Managers</TableHead>
                                    <TableHead className="pr-4 text-right">Projects</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {tenants.map((tenant) => (
                                    <TableRow key={tenant.id}>
                                        <TableCell className="px-4">
                                            <Link
                                                href={`/tenants/${tenant.id}/edit`}
                                                className="text-primary font-medium hover:underline"
                                                style={{ marginInlineStart: `${tenant.depth * 1.25}rem` }}
                                            >
                                                {tenant.name}
                                            </Link>
                                        </TableCell>
                                        <TableCell className="whitespace-normal">
                                            {tenant.managers?.map((manager) => manager.name).join(', ')}
                                        </TableCell>
                                        <TableCell className="pr-4 text-right tabular-nums">
                                            <Link
                                                href={`/projects?tenant=${tenant.id}`}
                                                className="text-primary hover:underline"
                                                aria-label={`${tenant.projects_count} projects in ${tenant.name}`}
                                            >
                                                {tenant.projects_count}
                                            </Link>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </Panel>
                <Panel title="New tenant">
                    <Form action="/tenants" method="post" resetOnSuccess className="grid gap-4">
                        {({ processing }) => (
                            <>
                                <Field name="name" label="Name" required>
                                    {(control) => <Input {...control} />}
                                </Field>
                                <Field name="parent_id" label="Part of">
                                    {(control) => <TenantSelect {...control} tenants={tenants} placeholder="Nothing" />}
                                </Field>
                                <Button type="submit" disabled={processing}>
                                    Add tenant
                                </Button>
                            </>
                        )}
                    </Form>
                </Panel>
            </div>
        </>
    );
}
