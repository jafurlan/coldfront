// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Button, DynamicFields, Input, Notice, PageHeader, Panel, type FieldDefinition } from '@coldfront/ui';
import { Form, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import Work, { type WorkData } from './Work';

interface Props {
    title: string;
    project: { id: number; name: string };
    path: string;
    source: string;
    q: string;
    results: (WorkData & { key: string; added: boolean })[];
    failed: boolean;
    fields: FieldDefinition[];
}

export default function Add({ title, project, path, source, q, results, failed, fields }: Props) {
    const [adding, setAdding] = useState<string>();

    return (
        <div className="max-w-2xl">
            <PageHeader
                title={title}
                context={
                    <Link href={`/projects/${project.id}`} className="text-primary hover:underline">
                        {project.name}
                    </Link>
                }
            />
            <Panel title={`Search ${source}`}>
                <Form action={`${path}/create`} method="get" className="flex gap-2">
                    {({ processing }) => (
                        <>
                            <Input
                                type="search"
                                name="q"
                                aria-label={`Search ${source}`}
                                placeholder={source === 'Crossref' ? 'Title, author or DOI' : 'Keywords or award number'}
                                defaultValue={q}
                            />
                            <Button type="submit" variant="outline" disabled={processing}>
                                {processing ? 'Searching' : 'Search'}
                            </Button>
                        </>
                    )}
                </Form>
                {failed && (
                    <div className="mt-4">
                        <Notice
                            tone="warning"
                            title={`${source} didn't answer`}
                            message="Try again in a moment, or enter the details below."
                        />
                    </div>
                )}
                {q && !failed && results.length === 0 && (
                    <p className="text-muted-foreground mt-4">{source} has nothing that matches.</p>
                )}
                {results.length > 0 && (
                    <ul className="mt-4 grid gap-3">
                        {results.map((work) => (
                            <li key={work.key} className="flex items-start justify-between gap-4">
                                <Work work={work} />
                                <Button
                                    size="sm"
                                    variant="outline"
                                    aria-label={`Add ${work.title}`}
                                    disabled={work.added || adding !== undefined}
                                    onClick={() =>
                                        router.post(
                                            `${path}/import`,
                                            { key: work.key },
                                            {
                                                preserveScroll: true,
                                                preserveState: true,
                                                onStart: () => setAdding(work.key),
                                                onFinish: () => setAdding(undefined),
                                            },
                                        )
                                    }
                                >
                                    {work.added ? 'Added' : adding === work.key ? 'Adding' : 'Add'}
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
            <Panel title="Enter it by hand">
                <Form action={path} method="post" className="grid gap-4">
                    {({ processing }) => (
                        <>
                            <DynamicFields prefix="values" fields={fields} />
                            <Button type="submit" className="justify-self-start" disabled={processing}>
                                {title}
                            </Button>
                        </>
                    )}
                </Form>
            </Panel>
        </div>
    );
}
