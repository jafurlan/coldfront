// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Deferred, Link, usePage } from '@inertiajs/react';
import { lazy, Suspense } from 'react';
import { daysUntil, describeDays, formatDate, formatDay } from '@/lib/dates';
import type { AllocationRow, Chart, SharedProps, Slots } from '@/types';
import AllocationTable from '@/ui/allocation-table';
import Columns from '@/ui/columns';
import Nothing from '@/ui/nothing';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import PluginSlot from '@/ui/plugin-slot';
import { Button } from '@/ui/shadcn/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/ui/shadcn/item';
import { Skeleton } from '@/ui/shadcn/skeleton';

const Statistics = lazy(() => import('@/ui/statistics'));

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
    /** Loads after the rest of the page. */
    charts?: Chart[];
}

export default function Dashboard({ waiting, ending, runningOut, slots, charts }: Props) {
    const isAdmin = usePage<SharedProps>().props.user?.is_admin;

    return (
        <>
            <PageHeader title="Dashboard" />
            <PluginSlot components={slots.alerts} />
            <Columns
                aside={
                    <>
                        <RunningOut allocations={runningOut} />
                        <PluginSlot components={slots.aside} />
                    </>
                }
            >
                <Panel title={isAdmin ? 'Waiting for your decision' : 'Waiting for approval'}>
                    {waiting.length === 0 ? (
                        <Nothing>No requests are waiting.</Nothing>
                    ) : (
                        <ItemGroup className="gap-2">
                            {waiting.map((request) => (
                                <Item
                                    key={`${request.id}-${request.change}`}
                                    variant="outline"
                                    size="sm"
                                    role="listitem"
                                >
                                    <ItemContent>
                                        <ItemTitle>
                                            {request.resource}
                                            <span className="text-muted-foreground font-normal">
                                                {request.change ? 'change' : 'new'}
                                            </span>
                                        </ItemTitle>
                                        <ItemDescription>
                                            {request.requester} asked on {formatDay(request.created_at)} for{' '}
                                            {request.project}
                                        </ItemDescription>
                                    </ItemContent>
                                    <ItemActions>
                                        <Button size="sm" variant={isAdmin ? 'default' : 'outline'} asChild>
                                            <Link
                                                href={`/allocations/${request.id}`}
                                                aria-label={`${isAdmin ? 'Review' : 'Open'} ${request.resource}`}
                                            >
                                                {isAdmin ? 'Review' : 'Open'}
                                            </Link>
                                        </Button>
                                    </ItemActions>
                                </Item>
                            ))}
                        </ItemGroup>
                    )}
                </Panel>
                <Panel title="Ending soon">
                    <AllocationTable allocations={ending} showProject empty="No allocations end in the next 30 days.">
                        {(allocation) =>
                            allocation.renewing ? (
                                <span className="text-muted-foreground">Change requested</span>
                            ) : (
                                allocation.available && (
                                    <Button size="sm" variant="outline" asChild>
                                        <Link
                                            href={`/allocations/${allocation.id}/change-requests/create?renew=1`}
                                            aria-label={`Renew ${allocation.resource}`}
                                        >
                                            Renew
                                        </Link>
                                    </Button>
                                )
                            )
                        }
                    </AllocationTable>
                </Panel>
                <PluginSlot components={slots.main} />
            </Columns>
            <Deferred data="charts" fallback={<Skeleton className="h-96" />}>
                <Suspense fallback={<Skeleton className="h-96" />}>
                    {charts && charts.length > 0 && <Statistics charts={charts} />}
                </Suspense>
            </Deferred>
        </>
    );
}

function RunningOut({ allocations }: { allocations: Running[] }) {
    return (
        <Panel title="Running out">
            {allocations.length === 0 ? (
                <p className="text-muted-foreground">At the current rate, no allowance runs out in the next 30 days.</p>
            ) : (
                <ul className="grid gap-3">
                    {allocations.map(({ id, resource, project, runs_out_on: day }) => (
                        <li key={id}>
                            <Link href={`/allocations/${id}`} className="text-primary font-medium hover:underline">
                                {resource}
                            </Link>
                            <p className="text-muted-foreground">{project}</p>
                            {day && (
                                <p className="flex items-center gap-2 tabular-nums">
                                    <span aria-hidden className="bg-warning size-2 rounded-full" />
                                    {daysUntil(day) <= 0
                                        ? 'Nothing left'
                                        : `Empty ${describeDays(daysUntil(day))}, on ${formatDate(day)}`}
                                </p>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    );
}
