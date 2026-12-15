// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { router, useForm } from '@inertiajs/react';
import ConfirmButton from '@/ui/confirm-button';
import Field from '@/ui/field';
import NativeSelect from '@/ui/native-select';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Checkbox } from '@/ui/shadcn/checkbox';
import { Input } from '@/ui/shadcn/input';
import { Label } from '@/ui/shadcn/label';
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

export default function Index({ customFields }: { customFields: CustomField[] | null }) {
    const fields = customFields ?? [];

    return (
        <>
            <PageHeader title="Custom fields" context="Extra questions on project and allocation forms." />
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
                <Panel flush>
                    {fields.length === 0 ? (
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
                                {fields.map((field) => (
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
    const form = useForm({ subject: 'allocation', label: '', name: '', type: 'text', required: false, options: '' });
    form.transform((data) => ({
        ...data,
        options: data.options
            .split('\n')
            .map((option) => option.trim())
            .filter(Boolean),
    }));

    return (
        <Panel title="New custom field">
            <form
                className="grid gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.post('/custom-fields', { preserveScroll: true, onSuccess: () => form.reset() });
                }}
            >
                <Field id="label" label="Label" error={form.errors.label} required>
                    <Input
                        id="label"
                        value={form.data.label}
                        onChange={(event) =>
                            form.setData({
                                ...form.data,
                                label: event.target.value,
                                name: event.target.value
                                    .toLowerCase()
                                    .replace(/[^a-z0-9]+/g, '_')
                                    .replace(/^[^a-z]+|_+$/g, ''),
                            })
                        }
                    />
                </Field>
                <Field
                    id="name"
                    label="Name"
                    help="How the field is stored. It can't change later."
                    error={form.errors.name}
                    required
                >
                    <Input
                        id="name"
                        className="font-mono"
                        value={form.data.name}
                        onChange={(event) => form.setData('name', event.target.value)}
                    />
                </Field>
                <Field id="subject" label="Ask on" error={form.errors.subject} required>
                    <NativeSelect
                        id="subject"
                        options={subjects}
                        value={form.data.subject}
                        onChange={(event) => form.setData('subject', event.target.value)}
                    />
                </Field>
                <Field id="type" label="Type" error={form.errors.type} required>
                    <NativeSelect
                        id="type"
                        options={types}
                        value={form.data.type}
                        onChange={(event) => form.setData('type', event.target.value)}
                    />
                </Field>
                {form.data.type === 'select' && (
                    <Field id="options" label="Choices" help="One on each line." error={form.errors.options} required>
                        <Textarea
                            id="options"
                            value={form.data.options}
                            onChange={(event) => form.setData('options', event.target.value)}
                        />
                    </Field>
                )}
                <div className="flex items-center gap-2">
                    <Checkbox
                        id="required"
                        checked={form.data.required}
                        onCheckedChange={(checked) => form.setData('required', checked === true)}
                    />
                    <Label htmlFor="required">Required</Label>
                </div>
                <Button type="submit" disabled={form.processing}>
                    Add field
                </Button>
            </form>
        </Panel>
    );
}
