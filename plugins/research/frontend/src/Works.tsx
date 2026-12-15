// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Button, ConfirmButton, ItemGroup, Nothing, Panel } from '@coldfront/ui';
import { Link, router } from '@inertiajs/react';
import Work, { type WorkData } from './Work';

interface Props {
    title: string;
    empty: string;
    works: WorkData[];
    canEdit: boolean;
    path: string;
}

export default function Works({ title, empty, works, canEdit, path }: Props) {
    return (
        <Panel
            title={title}
            action={
                canEdit && (
                    <Button size="sm" variant="outline" asChild>
                        <Link href={`${path}/create`}>Add</Link>
                    </Button>
                )
            }
        >
            {works.length === 0 ? (
                <Nothing>{empty}</Nothing>
            ) : (
                <ItemGroup className="border-t">
                    {works.map((work) => (
                        <Work key={work.id} work={work}>
                            {canEdit && (
                                <ConfirmButton
                                    size="sm"
                                    variant="ghost"
                                    label="Remove"
                                    question="Remove it from this project?"
                                    consequence={`“${work.title}” stays on the other projects that list it.`}
                                    onConfirm={() => router.delete(`${path}/${work.id}`, { preserveScroll: true })}
                                />
                            )}
                        </Work>
                    ))}
                </ItemGroup>
            )}
        </Panel>
    );
}
