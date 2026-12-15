// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link } from '@inertiajs/react';
import type { Paginated, Tag, Tenant, User } from '@/types';
import NativeSelect from '@/ui/native-select';
import PageHeader from '@/ui/page-header';
import Pagination from '@/ui/pagination';
import Panel from '@/ui/panel';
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

    return (
        <>
            <PageHeader title="Projects">
                <Button asChild>
                    <Link href="/projects/create">New project</Link>
                </Button>
            </PageHeader>
            {(tenants.length > 0 || tags.length > 0) && (
                <Form action="/projects" method="get" className="mb-4 flex flex-wrap items-center gap-2">
                    {tenants.length > 0 && (
                        <TenantSelect
                            name="tenant"
                            aria-label="Tenant"
                            className="w-64"
                            placeholder="Any tenant"
                            tenants={tenants}
                            defaultValue={String(filters.tenant || '')}
                        />
                    )}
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
                    <Button type="submit" variant="outline">
                        Filter
                    </Button>
                </Form>
            )}
            <Panel flush>
                {projects.data.length === 0 ? (
                    <p className="text-muted-foreground px-4 py-6 text-center">
                        {filtered
                            ? 'No projects match.'
                            : "You aren't in any projects. Create one to request resources."}
                    </p>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="px-4">Name</TableHead>
                                <TableHead>Owner</TableHead>
                                <TableHead>Tenant</TableHead>
                                <TableHead className="pr-4 text-right">Allocations</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {projects.data.map((project) => (
                                <TableRow key={project.id}>
                                    <TableCell className="px-4">
                                        <Link
                                            href={`/projects/${project.id}`}
                                            className="text-primary font-medium hover:underline"
                                        >
                                            {project.name}
                                        </Link>
                                        <TagList tags={project.tags} />
                                    </TableCell>
                                    <TableCell>{project.owner.name}</TableCell>
                                    <TableCell>{project.tenant}</TableCell>
                                    <TableCell className="pr-4 text-right tabular-nums">
                                        {project.allocations_count ?? 0}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </Panel>
            <Pagination links={projects.links} />
        </>
    );
}
