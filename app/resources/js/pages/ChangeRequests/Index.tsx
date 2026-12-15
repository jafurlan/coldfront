// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, router, usePage } from '@inertiajs/react';
import { sentence } from '@/lib/utils';
import type { AllocationRow, ChangeRequest, Paginated, SharedProps } from '@/types';
import ChangeDecision from '@/ui/change-decision';
import Changes from '@/ui/changes';
import NativeSelect from '@/ui/native-select';
import PageHeader from '@/ui/page-header';
import Pagination from '@/ui/pagination';
import Panel from '@/ui/panel';
import StatusBadge from '@/ui/status-badge';

interface Props {
    changeRequests: Paginated<ChangeRequest & { allocation: AllocationRow }>;
    filters: { status: string };
    statuses: string[];
}

export default function Index({ changeRequests, filters, statuses }: Props) {
    const { user } = usePage<SharedProps>().props;

    return (
        <>
            <PageHeader title="Change requests">
                <NativeSelect
                    aria-label="Status"
                    className="w-40"
                    placeholder="Any status"
                    options={statuses.map((status) => ({ value: status, label: sentence(status) }))}
                    value={filters.status}
                    onChange={(event) =>
                        router.get('/change-requests', event.target.value ? { status: event.target.value } : {})
                    }
                />
            </PageHeader>
            <Panel flush>
                {changeRequests.data.length === 0 ? (
                    <p className="text-muted-foreground px-4 py-6 text-center">
                        {filters.status
                            ? `No change requests are ${filters.status}.`
                            : 'No one has asked for a change. Open an active allocation to request one.'}
                    </p>
                ) : (
                    <ul className="divide-y">
                        {changeRequests.data.map((change) => (
                            <li key={change.id} className="grid gap-3 px-4 py-4 md:grid-cols-[16rem_1fr_auto]">
                                <div className="min-w-0">
                                    <Link
                                        href={`/allocations/${change.allocation.id}`}
                                        className="text-primary font-medium hover:underline"
                                    >
                                        {change.allocation.resource}
                                    </Link>
                                    <p className="text-muted-foreground mb-1.5">{change.allocation.project}</p>
                                    <StatusBadge status={change.status} />
                                </div>
                                <div className="grid min-w-0 content-start gap-2">
                                    <Changes changes={change.changes} />
                                    <p className="text-muted-foreground max-w-prose break-words">
                                        {change.requester.name}: {change.reason}
                                    </p>
                                </div>
                                {user?.is_admin && <ChangeDecision id={change.id} status={change.status} />}
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
            <Pagination links={changeRequests.links} />
        </>
    );
}
