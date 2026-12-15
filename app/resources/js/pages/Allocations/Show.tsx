// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, router, usePage, usePoll } from '@inertiajs/react';
import { useEffect } from 'react';
import type { AllocationRow, Entry, SharedProps, Slots, User } from '@/types';
import ConfirmButton from '@/ui/confirm-button';
import Entries from '@/ui/entries';
import Notice from '@/ui/notice';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import PluginSlot from '@/ui/plugin-slot';
import { Button } from '@/ui/shadcn/button';
import StatusBadge from '@/ui/status-badge';
import Term from '@/ui/term';

interface AuditEntry {
    id: number;
    user: User | null;
    action: string;
    changes: Record<string, [unknown, unknown]>;
    created_at: string;
}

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
    history: AuditEntry[] | null;
    slots: Slots;
    errors: Record<string, string>;
}

export default function Show({ allocation, summary, details, history, slots, errors }: Props) {
    const { user } = usePage<SharedProps>().props;
    const { start, stop } = usePoll(2000, {}, { autoStart: false });

    useEffect(() => {
        if (allocation.status === 'approved') {
            start();
        } else {
            stop();
        }

        return stop;
    }, [allocation.status, start, stop]);

    return (
        <>
            <PageHeader
                title={summary.available ? summary.resource : 'Unavailable resource'}
                context={
                    <span className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={allocation.status} />
                        <Link href={`/projects/${allocation.project.id}`} className="text-primary hover:underline">
                            {allocation.project.name}
                        </Link>
                    </span>
                }
            >
                {user?.is_admin && <Actions allocation={allocation} />}
            </PageHeader>
            {errors.status && <Notice tone="danger" title={errors.status} />}
            {!summary.available && (
                <Notice
                    tone="warning"
                    title="This resource is unavailable"
                    message={`It has the type "${summary.resource_type}", which no installed plugin provides, or it was deleted.`}
                />
            )}
            <PluginSlot components={slots.alerts} />
            <Term
                status={allocation.status}
                requestedAt={allocation.created_at}
                reached={Object.fromEntries(
                    (history ?? [])
                        .filter((entry) => entry.changes.status)
                        .map((entry) => [String(entry.changes.status[1]), entry.created_at]),
                )}
                startsOn={allocation.starts_on}
                endsOn={allocation.ends_on}
            />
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
                    <PluginSlot components={slots.main} />
                    <Panel title="History">
                        <ol className="grid gap-2">
                            {(history ?? []).map((entry) => (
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

function describe(entry: AuditEntry): string {
    const who = entry.user?.name ?? 'ColdFront';
    const status = entry.changes.status;
    if (status) {
        return `${who} changed the status from ${String(status[0])} to ${String(status[1])}`;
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
                <Button variant="outline" onClick={() => router.post(`/allocations/${allocation.id}/provisioning`)}>
                    Provision again
                </Button>
            );
        case 'active':
            return <ConfirmButton label="Revoke" confirm="Confirm revocation" onConfirm={() => change('revoked')} />;
        default:
            return null;
    }
}
