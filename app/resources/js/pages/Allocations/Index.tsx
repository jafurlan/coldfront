// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import type { AllocationRow, FieldDefinition, Paginated } from '@/types';
import AllocationTable from '@/ui/allocation-table';
import NativeSelect from '@/ui/native-select';
import PageHeader from '@/ui/page-header';
import Pagination from '@/ui/pagination';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';

interface Filters {
    status: string;
    field: string;
    value: string;
}

interface Props {
    allocations: Paginated<AllocationRow>;
    filters: Filters;
    statuses: string[];
    customFields: FieldDefinition[];
    errors: Record<string, string>;
}

export default function Index({ allocations, filters, statuses, customFields, errors }: Props) {
    const [draft, setDraft] = useState(filters);
    const error = Object.entries(errors).find(([name]) => name.startsWith('filter.'))?.[1];

    return (
        <>
            <PageHeader title="Allocations">
                <Button asChild>
                    <Link href="/allocations/create">Request allocation</Link>
                </Button>
            </PageHeader>
            <form
                className="mb-4 flex flex-wrap items-center gap-2"
                onSubmit={(event) => {
                    event.preventDefault();
                    router.get('/allocations', { ...draft }, { preserveState: true });
                }}
            >
                <NativeSelect
                    aria-label="Status"
                    className="w-40"
                    placeholder="Any status"
                    options={statuses.map((status) => ({
                        value: status,
                        label: status[0].toUpperCase() + status.slice(1),
                    }))}
                    value={draft.status}
                    onChange={(event) => setDraft({ ...draft, status: event.target.value })}
                />
                {customFields.length > 0 && (
                    <>
                        <NativeSelect
                            aria-label="Custom field"
                            className="w-44"
                            placeholder="Any custom field"
                            options={customFields.map((field) => ({ value: field.name, label: field.label }))}
                            value={draft.field}
                            onChange={(event) => setDraft({ ...draft, field: event.target.value })}
                        />
                        <Input
                            aria-label="Custom field value"
                            className="w-44"
                            placeholder="Value"
                            disabled={draft.field === ''}
                            value={draft.value}
                            onChange={(event) => setDraft({ ...draft, value: event.target.value })}
                        />
                    </>
                )}
                <Button type="submit" variant="outline">
                    Filter
                </Button>
                {error && <p className="text-destructive text-xs">{error}</p>}
            </form>
            <Panel flush>
                <AllocationTable allocations={allocations.data} showProject empty="No allocations match." />
            </Panel>
            <Pagination links={allocations.links} />
        </>
    );
}
