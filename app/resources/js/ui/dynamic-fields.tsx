// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { FieldDefinition, FieldValues } from '@/types';
import CheckField from '@/ui/check-field';
import Field from '@/ui/field';
import NativeSelect from '@/ui/native-select';
import { Input } from '@/ui/shadcn/input';

interface Props {
    /** The form key that the values are sent under, which also prefixes the server's error names. */
    prefix: string;
    fields: FieldDefinition[];
    values?: FieldValues;
}

export default function DynamicFields({ prefix, fields, values = {} }: Props) {
    return fields.map((field) => {
        const name = `${prefix}.${field.name}`;
        const value = values[field.name];

        if (field.type === 'boolean') {
            return <CheckField key={name} name={name} label={field.label} defaultChecked={value === true} />;
        }

        const defaultValue = String(value ?? '');

        return (
            <Field key={name} name={name} label={field.label} help={field.help} required={field.required}>
                {(control) =>
                    field.type === 'select' ? (
                        <NativeSelect
                            {...control}
                            placeholder="Choose one"
                            options={field.options ?? []}
                            defaultValue={defaultValue}
                        />
                    ) : (
                        <Input
                            {...control}
                            type={field.type === 'date' ? 'date' : 'text'}
                            inputMode={field.type === 'integer' ? 'numeric' : undefined}
                            defaultValue={defaultValue}
                        />
                    )
                }
            </Field>
        );
    });
}
