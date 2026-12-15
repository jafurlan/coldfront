// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { daysUntil, describeDays, formatDate, formatDay } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { AllocationRow, SharedProps, Slots } from '@/types';
import EndDate from '@/ui/end-date';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import PluginSlot from '@/ui/plugin-slot';
import { Button } from '@/ui/shadcn/button';

interface Request extends AllocationRow {
    change: boolean;
    requester: string;
    created_at: string;
}

interface Running extends AllocationRow {
    renewing: boolean;
    runs_out_on: string | null;
}

interface Props {
    waiting: Request[];
    ending: Running[];
    runningOut: Running[];
    slots: Slots;
}

export default function Dashboard({ waiting, ending, runningOut, slots }: Props) {
    const { user } = usePage<SharedProps>().props;

    return (
        <>
            <PageHeader title="Dashboard" />
            <PluginSlot components={slots.alerts} />
            <div className={cn('grid items-start gap-4', slots.aside && 'lg:grid-cols-[1fr_20rem]')}>
                <div className="min-w-0">
                    <Panel title={user?.is_admin ? 'Waiting for your decision' : 'Waiting for approval'} flush>
                        <List items={waiting} empty="No requests are waiting.">
                            {(request) => (
                                <span className="text-muted-foreground">
                                    {request.requester} asked for {request.change ? 'a change' : 'this'} on{' '}
                                    {formatDay(request.created_at)}
                                </span>
                            )}
                        </List>
                    </Panel>
                    <Panel title="Ending soon" flush>
                        <List items={ending} empty="No allocations end in the next 30 days.">
                            {(allocation) => (
                                <>
                                    <span className="tabular-nums">
                                        <EndDate date={allocation.ends_on} status={allocation.status} />
                                    </span>
                                    {allocation.renewing ? (
                                        <span className="text-muted-foreground">Change requested</span>
                                    ) : (
                                        allocation.available && (
                                            <Button size="sm" variant="outline" asChild>
                                                <Link
                                                    href={`/allocations/${allocation.id}/change-requests/create?renew=1`}
                                                >
                                                    Renew
                                                </Link>
                                            </Button>
                                        )
                                    )}
                                </>
                            )}
                        </List>
                    </Panel>
                    <Panel title="Running out" flush>
                        <List
                            items={runningOut}
                            empty="At the current rate, no allowance runs out in the next 30 days."
                        >
                            {({ runs_out_on: day }) =>
                                day && (
                                    <span className="inline-flex items-center gap-2 tabular-nums">
                                        <span aria-hidden className="bg-warning size-2 rounded-full" />
                                        {daysUntil(day) <= 0
                                            ? 'Nothing left'
                                            : `Empty ${describeDays(daysUntil(day))}, on ${formatDate(day)}`}
                                    </span>
                                )
                            }
                        </List>
                    </Panel>
                    <PluginSlot components={slots.main} />
                </div>
                {slots.aside && (
                    <div className="min-w-0">
                        <PluginSlot components={slots.aside} />
                    </div>
                )}
            </div>
        </>
    );
}

function List<T extends AllocationRow>({
    items,
    empty,
    children,
}: {
    items: T[];
    empty: string;
    children: (item: T) => ReactNode;
}) {
    if (items.length === 0) {
        return <p className="text-muted-foreground px-4 py-4">{empty}</p>;
    }

    return (
        <ul className="divide-y">
            {items.map((item) => (
                <li
                    key={item.id}
                    className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2"
                >
                    <div className="min-w-0">
                        <Link href={`/allocations/${item.id}`} className="text-primary font-medium hover:underline">
                            {item.resource}
                        </Link>
                        <p className="text-muted-foreground">{item.project}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">{children(item)}</div>
                </li>
            ))}
        </ul>
    );
}
