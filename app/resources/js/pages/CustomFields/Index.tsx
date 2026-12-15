// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { router } from '@inertiajs/react';
import { useState } from 'react';
import CheckField from '@/ui/check-field';
import ConfirmButton from '@/ui/confirm-button';
import Field from '@/ui/field';
import FormDialog from '@/ui/form-dialog';
import NativeSelect from '@/ui/native-select';
import Nothing from '@/ui/nothing';
import PageHeader from '@/ui/page-header';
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
            <PageHeader title="Custom fields" context="Extra questions on project and allocation forms.">
                <NewField />
            </PageHeader>
            {customFields.length === 0 ? (
                <Nothing>There are no custom fields. Add one to ask for something that your site needs.</Nothing>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Label</TableHead>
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
        </>
    );
}

function Row({ field }: { field: CustomField }) {
    return (
        <TableRow>
            <TableCell>
                {field.label} <span className="text-muted-foreground ml-1 font-mono text-xs">{field.name}</span>
            </TableCell>
            <TableCell>{subjects.find((subject) => subject.value === field.subject)?.label}</TableCell>
            <TableCell>{types.find((type) => type.value === field.type)?.label}</TableCell>
            <TableCell>{field.required ? 'Yes' : 'No'}</TableCell>
            <TableCell className="text-right">
                <ConfirmButton
                    size="sm"
                    variant="ghost"
                    label="Delete"
                    question={`Delete “${field.label}”?`}
                    consequence="Forms and pages stop showing it. The answers that people gave are kept but hidden."
                    onConfirm={() => router.delete(`/custom-fields/${field.id}`)}
                />
            </TableCell>
        </TableRow>
    );
}

function NewField() {
    return (
        <FormDialog
            trigger={<Button>New field</Button>}
            title="New custom field"
            submit="Add field"
            action="/custom-fields"
            method="post"
            transform={(data) => ({
                ...data,
                options: String(data.options ?? '')
                    .split('\n')
                    .map((option) => option.trim())
                    .filter(Boolean),
            })}
        >
            <Questions />
        </FormDialog>
    );
}

/** Its own component, so that closing the dialog clears what was typed. */
function Questions() {
    const [name, setName] = useState('');
    const [type, setType] = useState('text');

    return (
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
        </>
    );
}
