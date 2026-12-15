// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Head, Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

export default function ErrorPage({ error }: { error: { status: number; message: string } }) {
    return (
        <main className="grid min-h-screen place-content-center gap-2 px-6 text-center">
            <Head title={error.message} />
            <p className="text-muted-foreground font-mono">{error.status}</p>
            <h1 className="text-xl font-semibold">{error.message}</h1>
            <Link href="/" className="text-primary hover:underline">
                Go to your projects
            </Link>
        </main>
    );
}

ErrorPage.layout = (page: ReactNode) => page;
