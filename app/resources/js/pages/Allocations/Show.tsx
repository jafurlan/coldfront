// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, router, usePage, usePoll } from '@inertiajs/react';
import { lazy, Suspense } from 'react';
import { ENDING_SOON, daysUntil, describeDays, formatDate } from '@/lib/dates';
import { live } from '@/lib/live';
import type {
    AllocationRow,
    AuditEntry,
    ChangeRequest,
    Discussion,
    Entry,
    SharedProps,
    Slots,
    Usage,
    User,
} from '@/types';
import ChangeDecision from '@/ui/change-decision';
import Changes from '@/ui/changes';
import Columns from '@/ui/columns';
import { CommentList } from '@/ui/comments';
import DecisionButton from '@/ui/decision-button';
import Entries from '@/ui/entries';
import Notice from '@/ui/notice';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import PluginSlot from '@/ui/plugin-slot';
import { Button } from '@/ui/shadcn/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/ui/shadcn/card';
import { Skeleton } from '@/ui/shadcn/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/shadcn/tabs';
import StatusBadge from '@/ui/status-badge';
import Tags from '@/ui/tags';
import Term from '@/ui/term';

// The chart library is large, so only pages that have a chart load it.
const UsageChart = lazy(() => import('@/ui/usage-chart'));

interface Props {
    allocation: {
        id: number;
        status: string;
        justification: string;
        starts_on: string | null;
        ends_on: string | null;
        created_at: string;
        project: { id: number; name: string };
        requester: User;
    };
    summary: AllocationRow;
    details: Entry[];
    history: AuditEntry[];
    openChange: ChangeRequest | null;
    usage: Usage | null;
    discussion: Discussion;
    slots: Slots;
}

export default function Show({ allocation, summary, details, history, openChange, usage, discussion, slots }: Props) {
    const { user } = usePage<SharedProps>().props;
    const waiting = allocation.status === 'approved' || openChange?.status === 'approved';
    const canChange = allocation.status === 'active' && summary.available && !openChange;
    const canRenew = canChange && allocation.ends_on !== null && daysUntil(allocation.ends_on) <= ENDING_SOON;

    return (
        <>
            {waiting && !live && <Poll />}
            <PageHeader
                title={summary.resource}
                trail={[
                    { label: 'Projects', href: '/projects' },
                    { label: allocation.project.name, href: `/projects/${allocation.project.id}` },
                ]}
                status={<StatusBadge status={allocation.status} />}
                context={<Tags discussion={discussion} />}
            >
                {canRenew && (
                    <Button asChild>
                        <Link href={`/allocations/${allocation.id}/change-requests/create?renew=1`}>Renew</Link>
                    </Button>
                )}
                {canChange && (
                    <Button variant="outline" asChild>
                        <Link href={`/allocations/${allocation.id}/change-requests/create`}>Request change</Link>
                    </Button>
                )}
                {user?.is_admin && <Actions allocation={allocation} />}
            </PageHeader>
            {!summary.available && (
                <Notice
                    tone="warning"
                    title="This resource is unavailable"
                    message={`It has the type "${summary.resource_type}", which no installed plugin provides, or it was deleted.`}
                />
            )}
            {usage?.runs_out_on && (
                <Notice
                    tone="warning"
                    title={
                        daysUntil(usage.runs_out_on) <= 0
                            ? 'The whole allowance is used'
                            : `At this rate, the allowance runs out ${describeDays(daysUntil(usage.runs_out_on))}`
                    }
                    message={`Expected on ${formatDate(usage.runs_out_on)}, from the use of the last 30 days. Request a change to get more.`}
                />
            )}
            <PluginSlot components={slots.alerts} />
            <Term
                status={allocation.status}
                requestedAt={allocation.created_at}
                reached={Object.fromEntries(
                    history
                        .filter((entry) => entry.changes.status)
                        .map((entry) => [String(entry.changes.status[1]), entry.created_at]),
                )}
                startsOn={allocation.starts_on}
                endsOn={allocation.ends_on}
            />
            {openChange && (
                <Card className="mb-10 gap-4 rounded-lg py-5 shadow-none">
                    <CardHeader className="px-5">
                        <CardTitle>
                            {openChange.status === 'approved'
                                ? 'Change being applied'
                                : 'Change waiting for a decision'}
                        </CardTitle>
                        <CardDescription className="max-w-prose break-words">
                            {openChange.requester.name}: {openChange.reason}
                        </CardDescription>
                        {user?.is_admin && (
                            <CardAction>
                                <ChangeDecision id={openChange.id} status={openChange.status} />
                            </CardAction>
                        )}
                    </CardHeader>
                    <CardContent className="px-5">
                        <Changes changes={openChange.changes} />
                    </CardContent>
                </Card>
            )}
            <Columns aside={slots.aside && <PluginSlot components={slots.aside} />}>
                <Panel title="Details">
                    <Entries
                        entries={[
                            { label: 'Requested by', value: allocation.requester.name },
                            ...details,
                            { label: 'Justification', value: allocation.justification },
                        ]}
                    />
                </Panel>
                {usage && (
                    <Panel title="Use over time">
                        <Suspense fallback={<Skeleton className="h-72" />}>
                            <UsageChart usage={usage} />
                        </Suspense>
                    </Panel>
                )}
                <PluginSlot components={slots.main} />
                <Tabs defaultValue="comments">
                    <TabsList>
                        <TabsTrigger value="comments">
                            Comments{discussion.comments.length > 0 && ` (${discussion.comments.length})`}
                        </TabsTrigger>
                        <TabsTrigger value="history">History</TabsTrigger>
                    </TabsList>
                    <TabsContent value="comments" className="pt-4">
                        <CommentList discussion={discussion} />
                    </TabsContent>
                    <TabsContent value="history" className="pt-4">
                        <ol className="grid gap-2.5">
                            {history.map((entry) => (
                                <li key={entry.id} className="flex flex-wrap justify-between gap-x-4">
                                    <span>{describe(entry)}</span>
                                    <time dateTime={entry.created_at} className="text-muted-foreground">
                                        {new Date(entry.created_at).toLocaleString()}
                                    </time>
                                </li>
                            ))}
                        </ol>
                    </TabsContent>
                </Tabs>
            </Columns>
        </>
    );
}

/** Reloads the page's data while a workflow is changing it. */
function Poll() {
    usePoll(2000);

    return null;
}

function describe(entry: AuditEntry): string {
    const who = entry.user?.name ?? 'ColdFront';
    const status = entry.changes.status;
    if (status) {
        return `${who} changed the status from ${String(status[0])} to ${String(status[1])}`;
    }
    if (entry.changes.tags) {
        return `${who} changed the tags`;
    }
    if (entry.changes.ends_on) {
        return `${who} changed the end date`;
    }

    return entry.action === 'created' ? `${who} requested this` : `${who} ${entry.action} this`;
}

function Actions({ allocation }: Pick<Props, 'allocation'>) {
    const action = `/allocations/${allocation.id}/status`;

    switch (allocation.status) {
        case 'requested':
            return (
                <>
                    <DecisionButton
                        label="Deny"
                        question="Deny this request?"
                        consequence="The project doesn't get the resource. The requester can send a new request."
                        action={action}
                        status="denied"
                    />
                    <DecisionButton
                        label="Approve"
                        question="Approve this request?"
                        consequence="The project gets access as soon as the resource is set up."
                        action={action}
                        status="approved"
                    />
                </>
            );
        case 'approved':
            return (
                <Button
                    variant="outline"
                    onClick={() => router.put(action, { status: 'approved' }, { preserveScroll: true })}
                >
                    Provision again
                </Button>
            );
        case 'active':
            return (
                <DecisionButton
                    label="Revoke"
                    question="Revoke this allocation?"
                    consequence="The project loses access to the resource. You can't undo this."
                    action={action}
                    status="revoked"
                />
            );
        default:
            return null;
    }
}
