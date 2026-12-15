// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useState } from 'react';
import { Button } from '@/ui/shadcn/button';

/** A button that asks for a second click. Moving focus away cancels. */
export default function ConfirmButton({
    label,
    confirm,
    size,
    onConfirm,
}: {
    label: string;
    confirm: string;
    size?: 'sm';
    onConfirm: () => void;
}) {
    const [asking, setAsking] = useState(false);

    return (
        <Button
            size={size}
            variant={asking ? 'destructive' : 'outline'}
            onBlur={() => setAsking(false)}
            onClick={() => {
                setAsking(!asking);
                if (asking) {
                    onConfirm();
                }
            }}
        >
            {asking ? confirm : label}
        </Button>
    );
}
