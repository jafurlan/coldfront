// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Checkbox } from '@/ui/shadcn/checkbox';
import { Label } from '@/ui/shadcn/label';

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
        <div className="flex items-center gap-2">
            <Checkbox id={name} name={name} value="true" defaultChecked={defaultChecked} />
            <Label htmlFor={name}>{label}</Label>
        </div>
    );
}
