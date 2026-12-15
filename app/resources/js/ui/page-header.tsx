// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Head } from '@inertiajs/react';
import type { ReactNode } from 'react';

export default function PageHeader({
    title,
    context,
    children,
}: {
    title: string;
    context?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <Head title={title} />
            <div className="min-w-0">
                <h1 className="text-xl font-semibold text-balance">{title}</h1>
                {context && <div className="text-muted-foreground mt-1">{context}</div>}
            </div>
            {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
        </header>
    );
}
