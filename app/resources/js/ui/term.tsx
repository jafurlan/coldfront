// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { CSSProperties } from 'react';
import { ENDING_SOON, daysUntil, describeDays, formatDate, formatDay } from '@/lib/dates';
import { cn } from '@/lib/utils';

interface Props {
    status: string;
    requestedAt: string;
    /** When the allocation reached each status it has been through. */
    reached: Record<string, string | undefined>;
    startsOn: string | null;
    endsOn: string | null;
}

interface Stage {
    name: string;
    when: string;
    reached: boolean;
    /** How much of the line to the next stage is behind us, from 0 to 1. */
    progress: number;
    endingSoon?: boolean;
}

function stages({ status, requestedAt, reached, startsOn, endsOn }: Props): Stage[] {
    const requested = { name: 'Requested', when: formatDay(requestedAt), reached: true, progress: 1 };
    if (status === 'denied') {
        return [
            requested,
            { name: 'Denied', when: reached.denied ? formatDay(reached.denied) : '', reached: true, progress: 0 },
        ];
    }

    const closed = status === 'revoked' || status === 'expired';
    const approved = status !== 'requested';
    const active = status === 'active' || closed;
    const left = endsOn ? daysUntil(endsOn) : null;
    const elapsed = startsOn ? -daysUntil(startsOn) : 0;
    const spent = left === null ? 0 : left <= 0 ? 1 : elapsed / (elapsed + left);
    const path = [
        { ...requested, progress: approved ? 1 : 0 },
        {
            name: 'Approved',
            when: reached.approved ? formatDay(reached.approved) : approved ? '' : 'Waiting for an administrator',
            reached: approved,
            progress: active ? 1 : 0,
        },
        {
            name: 'Active',
            when: startsOn ? formatDate(startsOn) : approved ? 'Being set up' : '',
            reached: active,
            progress: closed ? 1 : active ? spent : 0,
            endingSoon: status === 'active' && left !== null && left <= ENDING_SOON,
        },
    ];
    if (closed) {
        return [
            ...path,
            {
                name: status === 'revoked' ? 'Revoked' : 'Expired',
                when: reached[status] ? formatDay(reached[status]) : '',
                reached: true,
                progress: 0,
            },
        ];
    }

    const ended = active && left !== null && left < 0;

    return [
        ...path,
        {
            name: ended ? 'Ended' : 'Ends',
            when: endsOn && left !== null ? `${formatDate(endsOn)}, ${describeDays(left)}` : 'No end date',
            reached: ended,
            progress: 0,
        },
    ];
}

/** Where an allocation is in its life. Amber means the same thing here as everywhere else: time is running out. */
export default function Term(props: Props) {
    const all = stages(props);

    return (
        <ol className="mb-10 flex flex-col sm:flex-row" aria-label="Allocation term">
            {all.map((stage, index) => {
                const last = index === all.length - 1;
                const fill = stage.endingSoon ? 'bg-warning' : 'bg-primary';

                return (
                    <li
                        key={stage.name}
                        className={cn(
                            'relative pb-5 pl-6 last:pb-0 sm:pt-6 sm:pr-4 sm:pb-0 sm:pl-0',
                            !last && 'sm:flex-1',
                            stage.name === 'Active' && 'sm:flex-[2]',
                        )}
                    >
                        {!last && (
                            <span
                                aria-hidden
                                style={{ '--done': `${stage.progress * 100}%` } as CSSProperties}
                                className="bg-border absolute top-2 bottom-[-0.5rem] left-[0.3125rem] w-0.5 sm:inset-x-0 sm:top-[0.3125rem] sm:bottom-auto sm:h-0.5 sm:w-auto"
                            >
                                <span
                                    className={cn(
                                        'absolute top-0 left-0 h-(--done) w-full sm:h-full sm:w-(--done)',
                                        fill,
                                    )}
                                />
                                {stage.progress > 0 && stage.progress < 1 && (
                                    <span className="front absolute -top-2.5 left-(--done) hidden h-5 sm:block" />
                                )}
                            </span>
                        )}
                        <span
                            aria-hidden
                            className={cn(
                                'absolute top-1 left-0 size-3 rounded-full border-2 sm:top-0',
                                stage.reached ? cn('border-transparent', fill) : 'border-border bg-background',
                            )}
                        />
                        <p className={cn('font-medium', !stage.reached && 'text-muted-foreground')}>{stage.name}</p>
                        <p className="text-muted-foreground text-xs">{stage.when}</p>
                    </li>
                );
            })}
        </ol>
    );
}
