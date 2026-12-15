// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import type { Paginated, User } from '@/types';
import PageHeader from '@/ui/page-header';
import Pagination from '@/ui/pagination';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';

interface Project {
    id: number;
    name: string;
    owner: User;
    allocations_count?: number;
}

export default function Index({ projects }: { projects: Paginated<Project> }) {
    return (
        <>
            <PageHeader title="Projects">
                <Button asChild>
                    <Link href="/projects/create">New project</Link>
                </Button>
            </PageHeader>
            <Panel flush>
                {projects.data.length === 0 ? (
                    <p className="text-muted-foreground px-4 py-6 text-center">
                        You aren't in any projects. Create one to request resources.
                    </p>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="px-4">Name</TableHead>
                                <TableHead>Owner</TableHead>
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
                                    </TableCell>
                                    <TableCell>{project.owner.name}</TableCell>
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
