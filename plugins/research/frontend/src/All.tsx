// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { PageHeader, Pagination, Panel, type Paginated } from '@coldfront/ui';
import { Link } from '@inertiajs/react';
import Work, { type WorkData } from './Work';

interface Props {
    title: string;
    works: Paginated<WorkData & { projects: { id: number; name: string }[] }>;
}

export default function All({ title, works }: Props) {
    return (
        <>
            <PageHeader title={title} context="From every project that you can see. Owners add them on the project." />
            <Panel flush>
                {works.data.length === 0 ? (
                    <p className="text-muted-foreground px-4 py-6 text-center">Nothing is listed yet.</p>
                ) : (
                    <ul className="divide-y">
                        {works.data.map((work) => (
                            <li key={work.id} className="grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[1fr_16rem]">
                                <Work work={work} />
                                <ul>
                                    {work.projects.map((project) => (
                                        <li key={project.id}>
                                            <Link
                                                href={`/projects/${project.id}`}
                                                className="text-primary hover:underline"
                                            >
                                                {project.name}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
            <Pagination links={works.links} />
        </>
    );
}
