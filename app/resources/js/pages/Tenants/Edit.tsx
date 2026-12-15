// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, router } from '@inertiajs/react';
import type { Tenant, User } from '@/types';
import ConfirmButton from '@/ui/confirm-button';
import Field from '@/ui/field';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import TenantSelect from '@/ui/tenant-select';

interface Props {
    tenant: { id: number; name: string; parent_id: number | null; managers: User[] };
    parents: Tenant[];
}

export default function Edit({ tenant, parents }: Props) {
    return (
        <>
            <PageHeader title={tenant.name}>
                <ConfirmButton
                    label="Delete tenant"
                    confirm="Confirm delete"
                    onConfirm={() => router.delete(`/tenants/${tenant.id}`)}
                />
            </PageHeader>
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
                <Panel title="Details">
                    <Form action={`/tenants/${tenant.id}`} method="put" className="grid gap-4">
                        {({ processing }) => (
                            <>
                                <Field name="name" label="Name" required>
                                    {(control) => <Input {...control} defaultValue={tenant.name} />}
                                </Field>
                                <Field name="parent_id" label="Part of">
                                    {(control) => (
                                        <TenantSelect
                                            {...control}
                                            tenants={parents}
                                            placeholder="Nothing"
                                            defaultValue={String(tenant.parent_id ?? '')}
                                        />
                                    )}
                                </Field>
                                <Button type="submit" className="justify-self-start" disabled={processing}>
                                    Save tenant
                                </Button>
                            </>
                        )}
                    </Form>
                </Panel>
                <Panel title="Managers">
                    <ul className="grid gap-1">
                        {tenant.managers.map((manager) => (
                            <li key={manager.id} className="flex min-h-8 items-center justify-between gap-2">
                                {manager.name}
                                <ConfirmButton
                                    size="sm"
                                    label="Remove"
                                    confirm="Confirm removal"
                                    onConfirm={() =>
                                        router.delete(`/tenants/${tenant.id}/managers/${manager.id}`, {
                                            preserveScroll: true,
                                        })
                                    }
                                />
                            </li>
                        ))}
                    </ul>
                    <Form
                        action={`/tenants/${tenant.id}/managers`}
                        method="post"
                        options={{ preserveScroll: true }}
                        resetOnSuccess
                        className="mt-2 grid gap-2"
                    >
                        {({ processing }) => (
                            <>
                                <Field name="email" label="Add by email" required>
                                    {(control) => <Input {...control} type="email" />}
                                </Field>
                                <Button type="submit" variant="outline" disabled={processing}>
                                    Add manager
                                </Button>
                            </>
                        )}
                    </Form>
                </Panel>
            </div>
        </>
    );
}
