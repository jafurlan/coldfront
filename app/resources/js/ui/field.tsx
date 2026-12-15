// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useFormContext } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { FieldDescription, FieldError, FieldLabel, Field as FieldRoot } from '@/ui/shadcn/field';

interface Control {
    id: string;
    name: string;
    'aria-invalid': boolean;
    'aria-describedby'?: string;
}

/** A labelled control inside Inertia's Form, which supplies the error for name. Spread the argument of children on the control. */
export default function Field({
    name,
    id = name,
    label,
    help,
    required,
    children,
}: {
    name: string;
    /** Set it when two forms on one page have a field with the same name. */
    id?: string;
    label: string;
    help?: string;
    required?: boolean;
    children: (control: Control) => ReactNode;
}) {
    const error = useFormContext()?.errors[name];
    const described = [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ');

    return (
        <FieldRoot data-invalid={error !== undefined} className="gap-1.5">
            <FieldLabel htmlFor={id}>
                {label}
                {!required && <span className="text-muted-foreground font-normal">(optional)</span>}
            </FieldLabel>
            {children({
                id,
                name,
                'aria-invalid': error !== undefined,
                'aria-describedby': described || undefined,
            })}
            {help && (
                <FieldDescription id={`${id}-help`} className="text-xs">
                    {help}
                </FieldDescription>
            )}
            {error && (
                <FieldError id={`${id}-error`} className="text-xs">
                    {error}
                </FieldError>
            )}
        </FieldRoot>
    );
}
