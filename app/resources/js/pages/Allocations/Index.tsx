// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import { sentence } from '@/lib/utils';
import type { AllocationRow, FieldDefinition, Paginated, Tag } from '@/types';
import AllocationTable from '@/ui/allocation-table';
import Filters from '@/ui/filters';
import NativeSelect from '@/ui/native-select';
import PageHeader from '@/ui/page-header';
import Pagination from '@/ui/pagination';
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
            <Filters action="/allocations">
                <NativeSelect
                    name="status"
                    aria-label="Status"
                    placeholder="Any status"
                    options={statuses.map((status) => ({ value: status, label: sentence(status) }))}
                    defaultValue={filters.status}
                />
                {tags.length > 0 && (
                    <NativeSelect
                        name="tag"
                        aria-label="Tag"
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
                            placeholder="Any custom field"
                            options={customFields.map((field) => ({ value: field.name, label: field.label }))}
                            defaultValue={filters.field}
                        />
                        <Input
                            name="value"
                            aria-label="Custom field value"
                            placeholder="Value"
                            className="w-40"
                            defaultValue={filters.value}
                        />
                        <Button type="submit" variant="outline">
                            Apply
                        </Button>
                    </>
                )}
                {error && <p className="text-destructive text-xs">{error}</p>}
            </Filters>
            <AllocationTable
                allocations={allocations.data}
                showProject
                empty="No allocations match. Change the filters, or request an allocation."
            />
            <Pagination links={allocations.links} />
        </>
    );
}
