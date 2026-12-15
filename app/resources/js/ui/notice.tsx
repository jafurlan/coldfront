// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/ui/shadcn/alert';

const tones = {
    info: { icon: Info, className: 'border-primary/25 bg-accent [&>svg]:text-primary' },
    warning: { icon: TriangleAlert, className: 'border-warning/50 bg-warning/12 [&>svg]:text-foreground' },
    danger: { icon: CircleAlert, className: 'border-destructive/40 bg-background [&>svg]:text-destructive' },
};

export interface NoticeProps {
    title: string;
    message?: string;
    tone?: keyof typeof tones;
    link?: { label: string; url: string };
}

export default function Notice({ title, message, tone = 'info', link }: NoticeProps) {
    const { icon: Icon, className } = tones[tone];

    return (
        <Alert className={cn('mb-4', className)}>
            <Icon aria-hidden />
            <AlertTitle className="line-clamp-none tracking-normal">{title}</AlertTitle>
            {message && <AlertDescription>{message}</AlertDescription>}
            {link && (
                <AlertDescription>
                    <Link href={link.url} className="text-primary hover:underline">
                        {link.label}
                    </Link>
                </AlertDescription>
            )}
        </Alert>
    );
}
