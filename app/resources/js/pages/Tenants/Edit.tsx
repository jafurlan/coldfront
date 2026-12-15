// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, router } from '@inertiajs/react';
import type { Tenant, User } from '@/types';
import Columns from '@/ui/columns';
import ConfirmButton from '@/ui/confirm-button';
import Field from '@/ui/field';
import FormDialog from '@/ui/form-dialog';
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
            <PageHeader title={tenant.name} trail={[{ label: 'Tenants', href: '/tenants' }]}>
                <ConfirmButton
                    label="Delete tenant"
                    question={`Delete ${tenant.name}?`}
                    consequence="Its managers lose access to its projects. The projects stay."
                    onConfirm={() => router.delete(`/tenants/${tenant.id}`)}
                />
            </PageHeader>
            <Columns aside={<Managers tenant={tenant} />}>
                <Form action={`/tenants/${tenant.id}`} method="put" className="grid max-w-xl gap-5">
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
            </Columns>
        </>
    );
}

function Managers({ tenant }: Pick<Props, 'tenant'>) {
    return (
        <Panel
            title="Managers"
            action={
                <FormDialog
                    trigger={
                        <Button size="sm" variant="outline">
                            Add
                        </Button>
                    }
                    title="Add manager"
                    description={`They can see every project in ${tenant.name} and below it, but not change them.`}
                    action={`/tenants/${tenant.id}/managers`}
                    method="post"
                >
                    <Field name="email" label="Email" help="They need an account." required>
                        {(control) => <Input {...control} type="email" />}
                    </Field>
                </FormDialog>
            }
        >
            {tenant.managers.length === 0 && <p className="text-muted-foreground">No one manages this tenant.</p>}
            <ul className="grid gap-1">
                {tenant.managers.map((manager) => (
                    <li key={manager.id} className="flex min-h-7 items-center justify-between gap-2">
                        {manager.name}
                        <ConfirmButton
                            size="xs"
                            variant="ghost"
                            label="Remove"
                            question={`Remove ${manager.name}?`}
                            consequence={`They no longer see the projects in ${tenant.name}, except their own.`}
                            onConfirm={() =>
                                router.delete(`/tenants/${tenant.id}/managers/${manager.id}`, { preserveScroll: true })
                            }
                        />
                    </li>
                ))}
            </ul>
        </Panel>
    );
}
