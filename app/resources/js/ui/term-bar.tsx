// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { ENDING_SOON, daysUntil } from '@/lib/dates';
import { months, place, type Axis } from '@/lib/terms';
import { cn } from '@/lib/utils';
import type { AllocationRow } from '@/types';

/** The names of the months, and of the line that crosses every bar below. */
export function TermAxis({ axis }: { axis: Axis }) {
    return (
        <div aria-hidden className="relative h-full min-h-10 text-xs font-normal">
            {months(axis).map((month) => (
                <span key={month.at} className="absolute bottom-2" style={{ left: `${month.at}%` }}>
                    {month.label}
                </span>
            ))}
            <span
                className="text-primary absolute bottom-2 -translate-x-1/2 font-semibold"
                style={{ left: `${place(0, axis)}%` }}
            >
                Today
            </span>
        </div>
    );
}

/** One allocation's term. The part behind today is pale and the rest is what is left. Screen readers get the end date from its own column. */
export default function TermBar({ allocation, axis }: { allocation: AllocationRow; axis: Axis }) {
    const { status, starts_on: startsOn, ends_on: endsOn } = allocation;
    const closed = ['denied', 'revoked', 'expired'].includes(status);
    const start = startsOn ? daysUntil(startsOn) : 0;
    const end = endsOn ? daysUntil(endsOn) : closed ? 0 : axis.to;
    const from = place(start, axis);
    const to = place(end, axis);
    const today = place(0, axis);
    const split = Math.min(to, Math.max(from, today));
    const endingSoon = status === 'active' && endsOn !== null && end <= ENDING_SOON;
    const bar = 'absolute top-1/2 h-2.5 -translate-y-1/2';

    return (
        <div aria-hidden className="absolute inset-0">
            {status === 'active' && (
                <>
                    <span
                        className={cn(bar, 'rounded-l-full', endingSoon ? 'bg-warning/30' : 'bg-primary/15')}
                        style={{ left: `${from}%`, width: `${split - from}%` }}
                    />
                    <span
                        className={cn(
                            bar,
                            endingSoon ? 'bg-warning' : 'bg-primary/55',
                            endsOn ? 'rounded-r-full' : 'open-ended',
                        )}
                        style={{ left: `${split}%`, width: `${to - split}%` }}
                    />
                </>
            )}
            {(status === 'requested' || status === 'approved') && (
                <span
                    className={cn(
                        bar,
                        'rounded-r-full border border-dashed',
                        status === 'requested' ? 'border-info bg-info/10' : 'border-primary bg-primary/10',
                        !endsOn && 'open-ended',
                    )}
                    style={{ left: `${from}%`, width: `${to - from}%` }}
                />
            )}
            {closed && startsOn && (
                <span
                    className={cn(bar, 'bg-muted-foreground/25 rounded-full')}
                    style={{ left: `${from}%`, width: `${Math.max(0, split - from)}%` }}
                />
            )}
            <span className="front absolute top-0 -bottom-px" style={{ left: `${today}%` }} />
        </div>
    );
}
