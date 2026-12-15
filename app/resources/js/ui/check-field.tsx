// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Checkbox } from '@/ui/shadcn/checkbox';
import { Field, FieldLabel } from '@/ui/shadcn/field';

export default function CheckField({
    name,
    label,
    defaultChecked,
}: {
    name: string;
    label: string;
    defaultChecked?: boolean;
}) {
    return (
        <Field orientation="horizontal" className="gap-2">
            <Checkbox id={name} name={name} value="true" defaultChecked={defaultChecked} />
            <FieldLabel htmlFor={name}>{label}</FieldLabel>
        </Field>
    );
}
