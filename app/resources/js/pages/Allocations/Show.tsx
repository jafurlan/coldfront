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
import Comments from '@/ui/comments';
import ConfirmButton from '@/ui/confirm-button';
import Entries from '@/ui/entries';
import Notice from '@/ui/notice';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import PluginSlot from '@/ui/plugin-slot';
import { Button } from '@/ui/shadcn/button';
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
                context={
                    <div className="grid gap-1.5">
                        <span className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={allocation.status} />
                            <Link href={`/projects/${allocation.project.id}`} className="text-primary hover:underline">
                                {allocation.project.name}
                            </Link>
                        </span>
                        <Tags discussion={discussion} />
                    </div>
                }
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
                <Panel
                    title={openChange.status === 'approved' ? 'Change being applied' : 'Change waiting for a decision'}
                    action={user?.is_admin && <ChangeDecision id={openChange.id} status={openChange.status} />}
                >
                    <Changes changes={openChange.changes} />
                    <p className="text-muted-foreground mt-2 max-w-prose break-words">
                        {openChange.requester.name}: {openChange.reason}
                    </p>
                </Panel>
            )}
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
                <div className="min-w-0">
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
                            <Suspense fallback={<div className="h-64" />}>
                                <UsageChart usage={usage} />
                            </Suspense>
                        </Panel>
                    )}
                    <PluginSlot components={slots.main} />
                    <Comments discussion={discussion} />
                    <Panel title="History">
                        <ol className="grid gap-2">
                            {history.map((entry) => (
                                <li key={entry.id} className="flex flex-wrap justify-between gap-x-4">
                                    <span>{describe(entry)}</span>
                                    <time dateTime={entry.created_at} className="text-muted-foreground">
                                        {new Date(entry.created_at).toLocaleString()}
                                    </time>
                                </li>
                            ))}
                        </ol>
                    </Panel>
                </div>
                <div className="min-w-0">
                    <PluginSlot components={slots.aside} />
                </div>
            </div>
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
    const change = (status: string) =>
        router.put(`/allocations/${allocation.id}/status`, { status }, { preserveScroll: true });

    switch (allocation.status) {
        case 'requested':
            return (
                <>
                    <ConfirmButton label="Deny" confirm="Confirm denial" onConfirm={() => change('denied')} />
                    <Button onClick={() => change('approved')}>Approve</Button>
                </>
            );
        case 'approved':
            return (
                <Button variant="outline" onClick={() => change('approved')}>
                    Provision again
                </Button>
            );
        case 'active':
            return <ConfirmButton label="Revoke" confirm="Confirm revocation" onConfirm={() => change('revoked')} />;
        default:
            return null;
    }
}
