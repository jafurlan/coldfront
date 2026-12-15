// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import type { AllocationRow, User } from '@/types';
import AllocationTable from '@/ui/allocation-table';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';

interface Props {
    q: string;
    projects: { id: number; name: string; description: string | null }[];
    allocations: AllocationRow[];
    resources: { id: number; type: string; name: string; label: string; details: string }[];
    people: User[];
}

export default function Search({ q, projects, allocations, resources, people }: Props) {
    if (!q) {
        return <PageHeader title="Search" context="Find projects, allocations, resources and people." />;
    }
    const found = projects.length + allocations.length + resources.length + people.length > 0;

    return (
        <>
            <PageHeader
                title={`Results for “${q}”`}
                context={!found && 'Nothing matches. Try part of a name, such as a project or a partition.'}
            />
            {projects.length > 0 && (
                <Panel title="Projects" flush>
                    <Rows>
                        {projects.map((project) => (
                            <li key={project.id} className="px-4 py-2.5">
                                <Link
                                    href={`/projects/${project.id}`}
                                    className="text-primary font-medium hover:underline"
                                >
                                    {project.name}
                                </Link>
                                {project.description && (
                                    <p className="text-muted-foreground line-clamp-1">{project.description}</p>
                                )}
                            </li>
                        ))}
                    </Rows>
                </Panel>
            )}
            {allocations.length > 0 && (
                <Panel title="Allocations" flush>
                    <AllocationTable allocations={allocations} showProject empty="" />
                </Panel>
            )}
            {resources.length > 0 && (
                <Panel
                    title="Resources"
                    action={
                        <Link href="/resources" className="text-primary hover:underline">
                            All resources
                        </Link>
                    }
                    flush
                >
                    <Rows>
                        {resources.map((resource) => (
                            <li key={`${resource.type}-${resource.id}`} className="px-4 py-2.5">
                                <p>
                                    <span className="font-medium">{resource.name}</span>
                                    <span className="text-muted-foreground ml-2">{resource.label}</span>
                                </p>
                                <p className="text-muted-foreground">{resource.details}</p>
                            </li>
                        ))}
                    </Rows>
                </Panel>
            )}
            {people.length > 0 && (
                <Panel title="People" flush>
                    <Rows>
                        {people.map((person) => (
                            <li key={person.id} className="flex flex-wrap justify-between gap-x-4 px-4 py-2.5">
                                <span className="font-medium">{person.name}</span>
                                <span className="text-muted-foreground">{person.email}</span>
                            </li>
                        ))}
                    </Rows>
                </Panel>
            )}
        </>
    );
}

function Rows({ children }: { children: ReactNode }) {
    return <ul className="divide-y">{children}</ul>;
}
