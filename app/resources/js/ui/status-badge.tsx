// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { cn } from '@/lib/utils';
import { Badge } from '@/ui/shadcn/badge';

const colors: Record<string, string> = {
    requested: 'border-info/25 bg-info/10 text-info',
    approved: 'border-primary/25 bg-primary/10 text-primary',
    applied: 'border-success/25 bg-success/10 text-success',
    active: 'border-success/25 bg-success/10 text-success',
    denied: 'border-destructive/25 bg-destructive/10 text-destructive',
    draft: 'border-info/25 bg-info/10 text-info',
    sent: 'border-primary/25 bg-primary/10 text-primary',
    paid: 'border-success/25 bg-success/10 text-success',
    overdue: 'border-destructive/25 bg-destructive/10 text-destructive',
    void: 'border-border bg-muted text-muted-foreground',
    revoked: 'border-border bg-muted text-muted-foreground',
    deactivated: 'border-border bg-muted text-muted-foreground',
    expired: 'border-border bg-muted text-muted-foreground',
};

export default function StatusBadge({ status }: { status: string }) {
    return (
        <Badge variant="outline" className={cn('capitalize', colors[status])}>
            {status}
        </Badge>
    );
}
