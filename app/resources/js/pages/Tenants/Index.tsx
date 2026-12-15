// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import type { Tenant } from '@/types';
import Field from '@/ui/field';
import FormDialog from '@/ui/form-dialog';
import Nothing from '@/ui/nothing';
import PageHeader from '@/ui/page-header';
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
            >
                <FormDialog
                    trigger={<Button>New tenant</Button>}
                    title="New tenant"
                    submit="Add tenant"
                    action="/tenants"
                    method="post"
                >
                    <Field name="name" label="Name" required>
                        {(control) => <Input {...control} />}
                    </Field>
                    <Field name="parent_id" label="Part of">
                        {(control) => <TenantSelect {...control} tenants={tenants} placeholder="Nothing" />}
                    </Field>
                </FormDialog>
            </PageHeader>
            {tenants.length === 0 ? (
                <Nothing>There are no tenants. Add one to group projects by department or institution.</Nothing>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Managers</TableHead>
                            <TableHead className="text-right">Projects</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {tenants.map((tenant) => (
                            <TableRow key={tenant.id}>
                                <TableCell className="font-medium">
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
                                <TableCell className="text-right tabular-nums">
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
        </>
    );
}
