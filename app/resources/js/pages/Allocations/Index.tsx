// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link } from '@inertiajs/react';
import { sentence } from '@/lib/utils';
import type { AllocationRow, FieldDefinition, Paginated, Tag } from '@/types';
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
    tag: number;
}

interface Props {
    allocations: Paginated<AllocationRow>;
    filters: Filters;
    statuses: string[];
    customFields: FieldDefinition[];
    tags: Tag[];
    errors: Record<string, string>;
}

export default function Index({ allocations, filters, statuses, customFields, tags, errors }: Props) {
    const error = Object.entries(errors).find(([name]) => name.startsWith('filter.'))?.[1];

    return (
        <>
            <PageHeader title="Allocations">
                <Button asChild>
                    <Link href="/allocations/create">Request allocation</Link>
                </Button>
            </PageHeader>
            <Form action="/allocations" method="get" className="mb-4 flex flex-wrap items-center gap-2">
                <NativeSelect
                    name="status"
                    aria-label="Status"
                    className="w-40"
                    placeholder="Any status"
                    options={statuses.map((status) => ({ value: status, label: sentence(status) }))}
                    defaultValue={filters.status}
                />
                {tags.length > 0 && (
                    <NativeSelect
                        name="tag"
                        aria-label="Tag"
                        className="w-40"
                        placeholder="Any tag"
                        options={tags.map((tag) => ({ value: String(tag.id), label: tag.name }))}
                        defaultValue={String(filters.tag || '')}
                    />
                )}
                {customFields.length > 0 && (
                    <>
                        <NativeSelect
                            name="field"
                            aria-label="Custom field"
                            className="w-44"
                            placeholder="Any custom field"
                            options={customFields.map((field) => ({ value: field.name, label: field.label }))}
                            defaultValue={filters.field}
                        />
                        <Input
                            name="value"
                            aria-label="Custom field value"
                            className="w-44"
                            placeholder="Value"
                            defaultValue={filters.value}
                        />
                    </>
                )}
                <Button type="submit" variant="outline">
                    Filter
                </Button>
                {error && <p className="text-destructive text-xs">{error}</p>}
            </Form>
            <Panel flush>
                <AllocationTable allocations={allocations.data} showProject empty="No allocations match." />
            </Panel>
            <Pagination links={allocations.links} />
        </>
    );
}
