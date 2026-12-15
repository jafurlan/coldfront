// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, router } from '@inertiajs/react';
import { useState } from 'react';
import CheckField from '@/ui/check-field';
import ConfirmButton from '@/ui/confirm-button';
import Field from '@/ui/field';
import NativeSelect from '@/ui/native-select';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';
import { Textarea } from '@/ui/shadcn/textarea';

interface CustomField {
    id: number;
    subject: string;
    name: string;
    label: string;
    type: string;
    required: boolean;
}

const subjects = [
    { value: 'allocation', label: 'Allocations' },
    { value: 'project', label: 'Projects' },
];

const types = [
    { value: 'text', label: 'Text' },
    { value: 'integer', label: 'Whole number' },
    { value: 'boolean', label: 'Yes or no' },
    { value: 'date', label: 'Date' },
    { value: 'select', label: 'Choice from a list' },
];

export default function Index({ customFields }: { customFields: CustomField[] }) {
    return (
        <>
            <PageHeader title="Custom fields" context="Extra questions on project and allocation forms." />
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
                <Panel flush>
                    {customFields.length === 0 ? (
                        <p className="text-muted-foreground px-4 py-6 text-center">There are no custom fields.</p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="px-4">Label</TableHead>
                                    <TableHead>Asked on</TableHead>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Required</TableHead>
                                    <TableHead>
                                        <span className="sr-only">Actions</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {customFields.map((field) => (
                                    <Row key={field.id} field={field} />
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </Panel>
                <NewField />
            </div>
        </>
    );
}

function Row({ field }: { field: CustomField }) {
    return (
        <TableRow>
            <TableCell className="px-4">
                {field.label} <span className="text-muted-foreground ml-1 font-mono text-xs">{field.name}</span>
            </TableCell>
            <TableCell>{subjects.find((subject) => subject.value === field.subject)?.label}</TableCell>
            <TableCell>{types.find((type) => type.value === field.type)?.label}</TableCell>
            <TableCell>{field.required ? 'Yes' : 'No'}</TableCell>
            <TableCell className="pr-4 text-right">
                <ConfirmButton
                    size="sm"
                    label="Delete"
                    confirm="Confirm delete"
                    onConfirm={() => router.delete(`/custom-fields/${field.id}`)}
                />
            </TableCell>
        </TableRow>
    );
}

function NewField() {
    const [name, setName] = useState('');
    const [type, setType] = useState('text');

    return (
        <Panel title="New custom field">
            <Form
                action="/custom-fields"
                method="post"
                options={{ preserveScroll: true }}
                transform={(data) => ({
                    ...data,
                    options: String(data.options ?? '')
                        .split('\n')
                        .map((option) => option.trim())
                        .filter(Boolean),
                })}
                resetOnSuccess
                onSuccess={() => {
                    setName('');
                    setType('text');
                }}
                className="grid gap-4"
            >
                {({ processing }) => (
                    <>
                        <Field name="label" label="Label" required>
                            {(control) => (
                                <Input
                                    {...control}
                                    onChange={(event) =>
                                        setName(
                                            event.target.value
                                                .toLowerCase()
                                                .replace(/[^a-z0-9]+/g, '_')
                                                .replace(/^[^a-z]+|_+$/g, ''),
                                        )
                                    }
                                />
                            )}
                        </Field>
                        <Field name="name" label="Name" help="How the field is stored. It can't change later." required>
                            {(control) => (
                                <Input
                                    {...control}
                                    className="font-mono"
                                    value={name}
                                    onChange={(event) => setName(event.target.value)}
                                />
                            )}
                        </Field>
                        <Field name="subject" label="Ask on" required>
                            {(control) => <NativeSelect {...control} options={subjects} />}
                        </Field>
                        <Field name="type" label="Type" required>
                            {(control) => (
                                <NativeSelect
                                    {...control}
                                    options={types}
                                    value={type}
                                    onChange={(event) => setType(event.target.value)}
                                />
                            )}
                        </Field>
                        {type === 'select' && (
                            <Field name="options" label="Choices" help="One on each line." required>
                                {(control) => <Textarea {...control} />}
                            </Field>
                        )}
                        <CheckField name="required" label="Required" />
                        <Button type="submit" disabled={processing}>
                            Add field
                        </Button>
                    </>
                )}
            </Form>
        </Panel>
    );
}
