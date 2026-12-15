// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form } from '@inertiajs/react';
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

export default function ProjectForm({ project, customFields }: Props) {
    return (
        <>
            <PageHeader title={project ? `Edit ${project.name}` : 'New project'} />
            <Panel className="max-w-2xl">
                <Form
                    action={project ? `/projects/${project.id}` : '/projects'}
                    method={project ? 'put' : 'post'}
                    className="grid gap-4 py-1"
                >
                    {({ processing }) => (
                        <>
                            <Field name="name" label="Name" required>
                                {(control) => <Input {...control} defaultValue={project?.name} />}
                            </Field>
                            <Field name="description" label="Description">
                                {(control) => <Textarea {...control} defaultValue={project?.description ?? ''} />}
                            </Field>
                            <DynamicFields
                                prefix="custom_fields"
                                fields={customFields}
                                values={project?.custom_fields}
                            />
                            <Button type="submit" className="justify-self-start" disabled={processing}>
                                {project ? 'Save project' : 'Create project'}
                            </Button>
                        </>
                    )}
                </Form>
            </Panel>
        </>
    );
}
