// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from 'react';
import { Label } from '@/ui/shadcn/label';

export default function Field({
    id,
    label,
    help,
    error,
    required,
    children,
}: {
    id: string;
    label: string;
    help?: string;
    error?: string;
    required?: boolean;
    children: ReactNode;
}) {
    return (
        <div className="grid gap-1.5">
            <Label htmlFor={id}>
                {label}
                {!required && <span className="text-muted-foreground font-normal">(optional)</span>}
            </Label>
            {children}
            {help && <p className="text-muted-foreground text-xs">{help}</p>}
            {error && (
                <p id={`${id}-error`} className="text-destructive text-xs">
                    {error}
                </p>
            )}
        </div>
    );
}
