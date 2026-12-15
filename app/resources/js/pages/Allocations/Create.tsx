// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, usePage } from '@inertiajs/react';
import { Fragment, useState } from 'react';
import type { FieldDefinition } from '@/types';
import DynamicFields from '@/ui/dynamic-fields';
import Field from '@/ui/field';
import NativeSelect from '@/ui/native-select';
import Notice from '@/ui/notice';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Textarea } from '@/ui/shadcn/textarea';

interface Named {
    id: number;
    name: string;
}

interface Offer extends Named {
    /** The projects that may request a reserved resource, or null when all may. */
    projects: number[] | null;
}

interface Props {
    projects: Named[];
    resources: { type: string; label: string; offers: Offer[]; fields: FieldDefinition[] }[];
    customFields: FieldDefinition[];
}

const choices = (records: Named[]) => records.map(({ id, name }) => ({ value: String(id), label: name }));

export default function Create({ projects, resources, customFields }: Props) {
    const query = new URLSearchParams(usePage().url.split('?')[1]);
    const [type, setType] = useState(query.get('type') ?? resources[0]?.type);
    const [project, setProject] = useState(
        query.get('project') ?? (projects.length === 1 ? String(projects[0].id) : ''),
    );
    const resource = resources.find((choice) => choice.type === type) ?? resources[0];

    if (!resource) {
        return <Notice title="There is nothing to request" message="No installed plugin offers resources." />;
    }

    const offers = resource.offers.filter(
        (offer) => offer.projects === null || !project || offer.projects.includes(Number(project)),
    );

    return (
        <>
            <PageHeader title="Request an allocation" />
            <Panel className="max-w-2xl">
                <Form action="/allocations" method="post" className="grid gap-4 py-1">
                    {({ processing }) => (
                        <>
                            <Field name="project_id" label="Project" required>
                                {(control) => (
                                    <NativeSelect
                                        {...control}
                                        placeholder="Choose a project"
                                        options={choices(projects)}
                                        value={project}
                                        onChange={(event) => setProject(event.target.value)}
                                    />
                                )}
                            </Field>
                            <Field name="resource_type" label="Kind" required>
                                {(control) => (
                                    <NativeSelect
                                        {...control}
                                        options={resources.map((choice) => ({
                                            value: choice.type,
                                            label: choice.label,
                                        }))}
                                        value={resource.type}
                                        onChange={(event) => setType(event.target.value)}
                                    />
                                )}
                            </Field>
                            <Fragment key={resource.type}>
                                <Field name="resource_id" label={resource.label} required>
                                    {(control) => (
                                        <NativeSelect
                                            {...control}
                                            placeholder="Choose one"
                                            options={choices(offers)}
                                            defaultValue={
                                                query.get('type') === resource.type ? (query.get('resource') ?? '') : ''
                                            }
                                        />
                                    )}
                                </Field>
                                <DynamicFields prefix="extension" fields={resource.fields} />
                            </Fragment>
                            <Field name="justification" label="Justification" required>
                                {(control) => <Textarea {...control} />}
                            </Field>
                            <Field name="ends_on" label="End date">
                                {(control) => <Input {...control} type="date" />}
                            </Field>
                            <DynamicFields prefix="custom_fields" fields={customFields} />
                            <Button type="submit" className="justify-self-start" disabled={processing}>
                                Send request
                            </Button>
                        </>
                    )}
                </Form>
            </Panel>
        </>
    );
}
