// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { ItemGroup, Nothing, PageHeader, Pagination, type Paginated } from '@coldfront/ui';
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
            {works.data.length === 0 ? (
                <Nothing>Nothing is listed yet. Open a project that you own to add something.</Nothing>
            ) : (
                <ItemGroup className="border-t">
                    {works.data.map((work) => (
                        <Work key={work.id} work={work}>
                            <ul className="w-56">
                                {work.projects.map((project) => (
                                    <li key={project.id}>
                                        <Link href={`/projects/${project.id}`} className="text-primary hover:underline">
                                            {project.name}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </Work>
                    ))}
                </ItemGroup>
            )}
            <Pagination links={works.links} />
        </>
    );
}
