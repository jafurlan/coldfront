// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import GuestLayout from '@/ui/guest-layout';
import { Button } from '@/ui/shadcn/button';

const help: Record<number, string> = {
    403: 'Your account may not open this page.',
    404: 'It may have been deleted, or your account may not see it.',
};

export default function ErrorPage({ error }: { error: { status: number; message: string } }) {
    return (
        <GuestLayout title={error.message}>
            <div className="grid gap-2">
                <h1 className="text-3xl leading-tight font-semibold font-stretch-85%">{error.message}</h1>
                <p className="text-muted-foreground">
                    {help[error.status] ?? `Try again in a moment. (${error.status})`}
                </p>
            </div>
            <Button asChild className="justify-self-start">
                <Link href="/">Go to the dashboard</Link>
            </Button>
        </GuestLayout>
    );
}

ErrorPage.layout = (page: ReactNode) => page;
