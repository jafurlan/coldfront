// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useState, type ComponentProps, type ReactNode } from 'react';
import type { FieldDefinition } from '@/types';
import CheckField from '@/ui/check-field';
import Field from '@/ui/field';
import FormDialog from '@/ui/form-dialog';
import NativeSelect from '@/ui/native-select';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Textarea } from '@/ui/shadcn/textarea';

const types: { value: FieldDefinition['type']; label: string }[] = [
    { value: 'text', label: 'Text' },
    { value: 'integer', label: 'Whole number' },
    { value: 'boolean', label: 'Yes or no' },
    { value: 'date', label: 'Date' },
    { value: 'select', label: 'Choice from a list' },
];

/** The name of a field type, as the list in NewField shows it. */
export function fieldType(type: string): string | undefined {
    return types.find((candidate) => candidate.value === type)?.label;
}

/** A button that opens the form for what Go calls a fields.Definition. Children are more questions for the same form. */
export default function NewField({
    title,
    action,
    variant,
    children,
}: {
    title: string;
    action: string;
    variant?: ComponentProps<typeof Button>['variant'];
    children?: ReactNode;
}) {
    return (
        <FormDialog
            trigger={<Button variant={variant}>New field</Button>}
            title={title}
            submit="Add field"
            action={action}
            method="post"
            transform={(data) => ({
                ...data,
                options: String(data.options ?? '')
                    .split('\n')
                    .map((option) => option.trim())
                    .filter(Boolean),
            })}
        >
            <Questions>{children}</Questions>
        </FormDialog>
    );
}

/** Its own component, so that closing the dialog clears what was typed. */
function Questions({ children }: { children: ReactNode }) {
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
            {children}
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
