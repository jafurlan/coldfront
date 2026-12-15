// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/ui/shadcn/alert';

const tones = {
    info: 'border-info/30 bg-info/10',
    warning: 'border-warning/40 bg-warning/15',
    danger: 'border-destructive/30 bg-destructive/10',
};

export interface NoticeProps {
    title: string;
    message?: string;
    tone?: keyof typeof tones;
}

export default function Notice({ title, message, tone = 'info' }: NoticeProps) {
    return (
        <Alert className={cn('mb-4', tones[tone])}>
            <AlertTitle>{title}</AlertTitle>
            {message && <AlertDescription>{message}</AlertDescription>}
        </Alert>
    );
}
