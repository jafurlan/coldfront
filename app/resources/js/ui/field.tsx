// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useFormContext } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { Label } from '@/ui/shadcn/label';

interface Control {
    id: string;
    name: string;
    'aria-invalid': boolean;
    'aria-describedby'?: string;
}

/** A labelled control inside Inertia's Form, which supplies the error for name. Spread the argument of children on the control. */
export default function Field({
    name,
    label,
    help,
    required,
    children,
}: {
    name: string;
    label: string;
    help?: string;
    required?: boolean;
    children: (control: Control) => ReactNode;
}) {
    const error = useFormContext()?.errors[name];
    const described = [help && `${name}-help`, error && `${name}-error`].filter(Boolean).join(' ');

    return (
        <div className="grid gap-1.5">
            <Label htmlFor={name}>
                {label}
                {!required && <span className="text-muted-foreground font-normal">(optional)</span>}
            </Label>
            {children({
                id: name,
                name,
                'aria-invalid': error !== undefined,
                'aria-describedby': described || undefined,
            })}
            {help && (
                <p id={`${name}-help`} className="text-muted-foreground text-xs">
                    {help}
                </p>
            )}
            {error && (
                <p id={`${name}-error`} className="text-destructive text-xs">
                    {error}
                </p>
            )}
        </div>
    );
}
