// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { cn } from '@/lib/utils';
import { Progress } from '@/ui/shadcn/progress';

/** How much of something is used. It turns amber when little is left. */
export default function Meter({ label, percent }: { label: string; percent: number }) {
    const shown = Math.min(100, Math.max(0, percent));

    return (
        <Progress
            aria-label={label}
            value={shown}
            className={cn(shown >= 90 && 'bg-warning/25 *:data-[slot=progress-indicator]:bg-warning')}
        />
    );
}
