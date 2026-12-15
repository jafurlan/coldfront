// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { router } from '@inertiajs/react';
import ConfirmButton from '@/ui/confirm-button';
import Field from '@/ui/field';
import NativeSelect from '@/ui/native-select';
import NewField, { fieldType } from '@/ui/new-field';
import Nothing from '@/ui/nothing';
import PageHeader from '@/ui/page-header';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';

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

export default function Index({ customFields }: { customFields: CustomField[] }) {
    return (
        <>
            <PageHeader title="Custom fields" context="Extra questions on project and allocation forms.">
                <NewField title="New custom field" action="/custom-fields">
                    <Field name="subject" label="Ask on" required>
                        {(control) => <NativeSelect {...control} options={subjects} />}
                    </Field>
                </NewField>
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
            <TableCell>{fieldType(field.type)}</TableCell>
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
