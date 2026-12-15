// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form } from '@inertiajs/react';
import type { FieldDefinition, FieldValues, Group, Tenant } from '@/types';
import DynamicFields from '@/ui/dynamic-fields';
import Field from '@/ui/field';
import NativeSelect from '@/ui/native-select';
import PageHeader from '@/ui/page-header';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Textarea } from '@/ui/shadcn/textarea';
import TenantSelect from '@/ui/tenant-select';

interface Props {
    project: {
        id: number;
        name: string;
        description: string | null;
        tenant_id: number | null;
        group_id: number | null;
        custom_fields: FieldValues;
    } | null;
    /** Empty for users who may not choose one, as are the groups. */
    tenants: Tenant[];
    groups: Group[];
    customFields: FieldDefinition[];
}

export default function ProjectForm({ project, customFields, tenants, groups }: Props) {
    return (
        <>
            <PageHeader
                title={project ? 'Edit project' : 'New project'}
                trail={[
                    { label: 'Projects', href: '/projects' },
                    ...(project ? [{ label: project.name, href: `/projects/${project.id}` }] : []),
                ]}
            />
            <Form
                action={project ? `/projects/${project.id}` : '/projects'}
                method={project ? 'put' : 'post'}
                className="grid max-w-xl gap-5"
            >
                {({ processing }) => (
                    <>
                        <Field name="name" label="Name" required>
                            {(control) => <Input {...control} defaultValue={project?.name} />}
                        </Field>
                        <Field name="description" label="Description">
                            {(control) => <Textarea {...control} defaultValue={project?.description ?? ''} />}
                        </Field>
                        {tenants.length > 0 && (
                            <Field name="tenant_id" label="Tenant">
                                {(control) => (
                                    <TenantSelect
                                        {...control}
                                        tenants={tenants}
                                        placeholder="None"
                                        defaultValue={String(project?.tenant_id ?? '')}
                                    />
                                )}
                            </Field>
                        )}
                        {groups.length > 0 && (
                            <Field name="group_id" label="Unix group" help="Everyone in the project belongs to it.">
                                {(control) => (
                                    <NativeSelect
                                        {...control}
                                        options={groups.map((group) => ({
                                            value: String(group.id),
                                            label: group.name,
                                        }))}
                                        placeholder="None"
                                        defaultValue={String(project?.group_id ?? '')}
                                    />
                                )}
                            </Field>
                        )}
                        <DynamicFields prefix="custom_fields" fields={customFields} values={project?.custom_fields} />
                        <Button type="submit" className="justify-self-start" disabled={processing}>
                            {project ? 'Save project' : 'Create project'}
                        </Button>
                    </>
                )}
            </Form>
        </>
    );
}
