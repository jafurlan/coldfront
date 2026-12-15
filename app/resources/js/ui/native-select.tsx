// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentProps } from 'react';
import type { FieldOption } from '@/types';
import { NativeSelectOption, NativeSelect as NativeSelectRoot } from '@/ui/shadcn/native-select';

export default function NativeSelect({
    options,
    placeholder,
    ...props
}: ComponentProps<typeof NativeSelectRoot> & { options: FieldOption[]; placeholder?: string }) {
    return (
        <NativeSelectRoot {...props}>
            {placeholder !== undefined && <NativeSelectOption value="">{placeholder}</NativeSelectOption>}
            {options.map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                    {option.label}
                </NativeSelectOption>
            ))}
        </NativeSelectRoot>
    );
}
