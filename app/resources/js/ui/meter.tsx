// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { cn } from '@/lib/utils';

export default function Meter({ label, percent }: { label: string; percent: number }) {
    const shown = Math.min(100, Math.max(0, percent));

    return (
        <div
            role="meter"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(shown)}
            className="bg-muted h-2 overflow-hidden rounded-full"
        >
            <div className={cn('h-full', shown >= 90 ? 'bg-warning' : 'bg-primary')} style={{ width: `${shown}%` }} />
        </div>
    );
}
