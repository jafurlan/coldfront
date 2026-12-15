// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Panel, StatusBadge, cn } from '@coldfront/ui';

interface Props {
    counts: { status: string; count: number }[];
}

const colors: Record<string, string> = {
    requested: 'bg-info',
    approved: 'bg-primary',
    active: 'bg-success',
    denied: 'bg-destructive',
    revoked: 'bg-muted-foreground',
    expired: 'bg-muted-foreground/50',
};

export default function Summary({ counts }: Props) {
    if (counts.length === 0) {
        return (
            <Panel title="Allocation summary">
                <p className="text-muted-foreground">There is nothing to count yet.</p>
            </Panel>
        );
    }

    return (
        <Panel title="Allocation summary">
            <div className="mb-3 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                {counts.map(({ status, count }) => (
                    <div key={status} className={cn('min-w-1', colors[status])} style={{ flexGrow: count }} />
                ))}
            </div>
            <ul className="grid gap-1.5">
                {counts.map(({ status, count }) => (
                    <li key={status} className="flex items-center justify-between">
                        <StatusBadge status={status} />
                        <span className="tabular-nums">{count}</span>
                    </li>
                ))}
            </ul>
        </Panel>
    );
}
