// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { FieldDefinition, FieldValues } from '@/types';
import Field from '@/ui/field';
import NativeSelect from '@/ui/native-select';
import { Checkbox } from '@/ui/shadcn/checkbox';
import { Input } from '@/ui/shadcn/input';
import { Label } from '@/ui/shadcn/label';

interface Props {
    /** The form key that holds the values, which also prefixes the server's error names. */
    prefix: string;
    fields: FieldDefinition[];
    values: FieldValues;
    errors: Record<string, string | undefined>;
    onChange: (values: FieldValues) => void;
}

export default function DynamicFields({ prefix, fields, values, errors, onChange }: Props) {
    return fields.map((field) => {
        const id = `${prefix}.${field.name}`;
        const error = errors[id];
        const value = values[field.name];
        const set = (next: string | boolean) => onChange({ ...values, [field.name]: next });

        if (field.type === 'boolean') {
            return (
                <div key={id} className="flex items-center gap-2">
                    <Checkbox id={id} checked={value === true} onCheckedChange={(checked) => set(checked === true)} />
                    <Label htmlFor={id}>{field.label}</Label>
                </div>
            );
        }

        const control = {
            id,
            value: typeof value === 'boolean' ? '' : (value ?? ''),
            'aria-invalid': error !== undefined,
            'aria-describedby': error ? `${id}-error` : undefined,
        };

        return (
            <Field key={id} id={id} label={field.label} help={field.help} error={error} required={field.required}>
                {field.type === 'select' ? (
                    <NativeSelect
                        {...control}
                        placeholder="Choose one"
                        options={field.options ?? []}
                        onChange={(event) => set(event.target.value)}
                    />
                ) : (
                    <Input
                        {...control}
                        type={field.type === 'date' ? 'date' : 'text'}
                        inputMode={field.type === 'integer' ? 'numeric' : undefined}
                        onChange={(event) => set(event.target.value)}
                    />
                )}
            </Field>
        );
    });
}
