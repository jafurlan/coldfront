// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import type { FieldOption } from '@/types';

export default function NativeSelect({
    options,
    placeholder,
    className,
    ...props
}: ComponentProps<'select'> & { options: FieldOption[]; placeholder?: string }) {
    return (
        <select
            className={cn(
                'border-input bg-card focus-visible:ring-ring/50 aria-invalid:border-destructive h-9 w-full rounded-md border px-3 outline-none focus-visible:ring-[3px]',
                className,
            )}
            {...props}
        >
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
    );
}
