// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useForm, usePage } from '@inertiajs/react';
import type { FieldDefinition, FieldOption, FieldValues } from '@/types';
import DynamicFields from '@/ui/dynamic-fields';
import Field from '@/ui/field';
import NativeSelect from '@/ui/native-select';
import Notice from '@/ui/notice';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Textarea } from '@/ui/shadcn/textarea';

interface ResourceChoice {
    type: string;
    label: string;
    options: FieldOption[];
    fields: FieldDefinition[];
}

interface Props {
    projects: FieldOption[];
    resources: ResourceChoice[];
    customFields: FieldDefinition[];
}

export default function Create({ projects, resources, customFields }: Props) {
    const query = new URLSearchParams(usePage().url.split('?')[1]);
    const onlyProject = projects.length === 1 ? projects[0].value : '';
    const form = useForm({
        project_id: query.get('project') ?? onlyProject,
        resource_type: query.get('type') ?? resources[0]?.type ?? '',
        resource_id: query.get('resource') ?? '',
        justification: '',
        ends_on: '',
        custom_fields: {} as FieldValues,
        extension: {} as FieldValues,
    });
    const resource = resources.find((choice) => choice.type === form.data.resource_type);

    if (resources.length === 0) {
        return <Notice title="There is nothing to request" message="No installed plugin offers resources." />;
    }

    form.transform((data) => ({
        ...data,
        project_id: Number(data.project_id),
        resource_id: Number(data.resource_id),
        ends_on: data.ends_on || null,
    }));

    return (
        <>
            <PageHeader title="Request an allocation" />
            <Panel className="max-w-2xl">
                <form
                    className="grid gap-4 py-1"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.post('/allocations');
                    }}
                >
                    <Field id="project_id" label="Project" error={form.errors.project_id} required>
                        <NativeSelect
                            id="project_id"
                            placeholder="Choose a project"
                            options={projects}
                            value={form.data.project_id}
                            onChange={(event) => form.setData('project_id', event.target.value)}
                        />
                    </Field>
                    {resources.length > 1 && (
                        <Field id="resource_type" label="Kind" error={form.errors.resource_type} required>
                            <NativeSelect
                                id="resource_type"
                                options={resources.map((choice) => ({ value: choice.type, label: choice.label }))}
                                value={form.data.resource_type}
                                onChange={(event) =>
                                    form.setData({
                                        ...form.data,
                                        resource_type: event.target.value,
                                        resource_id: '',
                                        extension: {},
                                    })
                                }
                            />
                        </Field>
                    )}
                    <Field
                        id="resource_id"
                        label={resource?.label ?? 'Resource'}
                        error={form.errors.resource_id}
                        required
                    >
                        <NativeSelect
                            id="resource_id"
                            placeholder="Choose one"
                            options={resource?.options ?? []}
                            value={form.data.resource_id}
                            onChange={(event) => form.setData('resource_id', event.target.value)}
                        />
                    </Field>
                    <DynamicFields
                        prefix="extension"
                        fields={resource?.fields ?? []}
                        values={form.data.extension}
                        errors={form.errors}
                        onChange={(values) => form.setData('extension', values)}
                    />
                    <Field id="justification" label="Justification" error={form.errors.justification} required>
                        <Textarea
                            id="justification"
                            value={form.data.justification}
                            aria-invalid={form.errors.justification !== undefined}
                            onChange={(event) => form.setData('justification', event.target.value)}
                        />
                    </Field>
                    <Field id="ends_on" label="End date" error={form.errors.ends_on}>
                        <Input
                            id="ends_on"
                            type="date"
                            value={form.data.ends_on}
                            onChange={(event) => form.setData('ends_on', event.target.value)}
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
                        Send request
                    </Button>
                </form>
            </Panel>
        </>
    );
}
