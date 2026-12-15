// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import type { Paginated, Tag, Tenant, User } from '@/types';
import Filters from '@/ui/filters';
import NativeSelect from '@/ui/native-select';
import Nothing from '@/ui/nothing';
import PageHeader from '@/ui/page-header';
import Pagination from '@/ui/pagination';
import { Button } from '@/ui/shadcn/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';
import { TagList } from '@/ui/tags';
import TenantSelect from '@/ui/tenant-select';

interface Project {
    id: number;
    name: string;
    owner: User;
    tenant: string;
    tags: Tag[];
    allocations_count?: number;
}

interface Props {
    projects: Paginated<Project>;
    filters: { tenant: number; tag: number };
    tenants: Tenant[];
    tags: Tag[];
}

export default function Index({ projects, filters, tenants, tags }: Props) {
    const filtered = filters.tenant > 0 || filters.tag > 0;
    const create = (
        <Button asChild>
            <Link href="/projects/create">New project</Link>
        </Button>
    );

    return (
        <>
            <PageHeader title="Projects">{create}</PageHeader>
            {(tenants.length > 0 || tags.length > 0) && (
                <Filters action="/projects">
                    {tenants.length > 0 && (
                        <TenantSelect
                            name="tenant"
                            aria-label="Tenant"
                            placeholder="Any tenant"
                            tenants={tenants}
                            defaultValue={String(filters.tenant || '')}
                        />
                    )}
                    {tags.length > 0 && (
                        <NativeSelect
                            name="tag"
                            aria-label="Tag"
                            placeholder="Any tag"
                            options={tags.map((tag) => ({ value: String(tag.id), label: tag.name }))}
                            defaultValue={String(filters.tag || '')}
                        />
                    )}
                </Filters>
            )}
            {projects.data.length === 0 ? (
                <Nothing action={!filtered && create}>
                    {filtered
                        ? 'No projects match. Choose another tenant or tag.'
                        : "You aren't in any projects. Create one to request resources."}
                </Nothing>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Owner</TableHead>
                            <TableHead>Tenant</TableHead>
                            <TableHead className="text-right">Allocations</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {projects.data.map((project) => (
                            <TableRow key={project.id}>
                                <TableCell className="whitespace-normal">
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                        <Link
                                            href={`/projects/${project.id}`}
                                            className="text-primary font-medium hover:underline"
                                        >
                                            {project.name}
                                        </Link>
                                        <TagList tags={project.tags} />
                                    </div>
                                </TableCell>
                                <TableCell>{project.owner.name}</TableCell>
                                <TableCell>{project.tenant}</TableCell>
                                <TableCell className="text-right tabular-nums">
                                    {project.allocations_count ?? 0}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
            <Pagination links={projects.links} />
        </>
    );
}
