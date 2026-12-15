// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form } from '@inertiajs/react';
import type { ReactNode } from 'react';

/** Choosing from a list in here applies it at once. A text field applies when the user presses Enter. */
export default function Filters({ action, children }: { action: string; children: ReactNode }) {
    return (
        <Form
            action={action}
            method="get"
            options={{ preserveScroll: true, preserveState: true }}
            onChange={(event) => {
                if (event.target instanceof HTMLSelectElement) {
                    event.currentTarget.requestSubmit();
                }
            }}
            className="mb-4 flex flex-wrap items-center gap-2"
        >
            {children}
        </Form>
    );
}
