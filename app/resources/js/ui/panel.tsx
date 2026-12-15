// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useContext, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { InRail } from '@/ui/columns';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/ui/shadcn/card';

/** A titled part of a page. It is a card in the side column, and sits directly on the page everywhere else. */
export default function Panel({
    title,
    action,
    className,
    children,
}: {
    title?: ReactNode;
    action?: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    const inRail = useContext(InRail);

    if (inRail) {
        return (
            <Card className={cn('gap-3 rounded-lg py-4 shadow-none', className)}>
                {title && (
                    <CardHeader className="grid-rows-1 items-center px-4">
                        <CardTitle>{title}</CardTitle>
                        {action && <CardAction className="row-span-1 self-center">{action}</CardAction>}
                    </CardHeader>
                )}
                <CardContent className="px-4">{children}</CardContent>
            </Card>
        );
    }

    return (
        <section className={cn('mb-10', className)}>
            {(title || action) && (
                <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold font-stretch-90%">{title}</h2>
                    {action}
                </div>
            )}
            {children}
        </section>
    );
}
