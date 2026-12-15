// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/ui/shadcn/card';

export default function Panel({
    title,
    action,
    flush,
    className,
    children,
}: {
    title?: ReactNode;
    action?: ReactNode;
    /** Drops the padding, for a table that fills the panel. */
    flush?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <Card className={cn('mb-4 gap-0 rounded-lg py-0 shadow-none', className)}>
            {title && (
                <CardHeader className="flex items-center justify-between gap-3 border-b px-4 py-3 [.border-b]:pb-3">
                    <CardTitle className="text-[0.9375rem]">{title}</CardTitle>
                    {action}
                </CardHeader>
            )}
            <CardContent className={cn(flush ? 'px-0' : 'px-4 py-3')}>{children}</CardContent>
        </Card>
    );
}
