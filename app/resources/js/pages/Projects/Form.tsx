// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useForm } from '@inertiajs/react';
import type { FieldDefinition, FieldValues } from '@/types';
import DynamicFields from '@/ui/dynamic-fields';
import Field from '@/ui/field';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Textarea } from '@/ui/shadcn/textarea';

interface Props {
    project: { id: number; name: string; description: string | null; custom_fields: FieldValues } | null;
    customFields: FieldDefinition[];
}

export default function Form({ project, customFields }: Props) {
    const form = useForm({
        name: project?.name ?? '',
        description: project?.description ?? '',
        custom_fields: project?.custom_fields ?? {},
    });

    return (
        <>
            <PageHeader title={project ? `Edit ${project.name}` : 'New project'} />
            <Panel className="max-w-2xl">
                <form
                    className="grid gap-4 py-1"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (project) {
                            form.put(`/projects/${project.id}`);
                        } else {
                            form.post('/projects');
                        }
                    }}
                >
                    <Field id="name" label="Name" error={form.errors.name} required>
                        <Input
                            id="name"
                            value={form.data.name}
                            aria-invalid={form.errors.name !== undefined}
                            onChange={(event) => form.setData('name', event.target.value)}
                        />
                    </Field>
                    <Field id="description" label="Description" error={form.errors.description}>
                        <Textarea
                            id="description"
                            value={form.data.description}
                            onChange={(event) => form.setData('description', event.target.value)}
                        />
                    </Field>
                    <DynamicFields
                        prefix="custom_fields"
                        fields={customFields}
                        values={form.data.custom_fields}
                        errors={form.errors}
                        onChange={(values) => form.setData('custom_fields', values)}
                    />
                    <Button type="submit" className="justify-self-start" disabled={form.processing}>
                        {project ? 'Save project' : 'Create project'}
                    </Button>
                </form>
            </Panel>
        </>
    );
}
