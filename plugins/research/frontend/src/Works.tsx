// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Button, ConfirmButton, Panel } from '@coldfront/ui';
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
                <p className="text-muted-foreground">{empty}</p>
            ) : (
                <ul className="grid gap-3">
                    {works.map((work) => (
                        <li key={work.id} className="flex items-start justify-between gap-4">
                            <Work work={work} />
                            {canEdit && (
                                <ConfirmButton
                                    size="sm"
                                    label="Remove"
                                    confirm="Confirm removal"
                                    onConfirm={() => router.delete(`${path}/${work.id}`, { preserveScroll: true })}
                                />
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    );
}
