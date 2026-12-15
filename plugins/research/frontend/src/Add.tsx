// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
    Button,
    DynamicFields,
    FieldGroup,
    InputGroup,
    InputGroupAddon,
    InputGroupButton,
    InputGroupInput,
    ItemGroup,
    Nothing,
    Notice,
    PageHeader,
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
    type FieldDefinition,
} from '@coldfront/ui';
import { Form, router } from '@inertiajs/react';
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
                trail={[
                    { label: 'Projects', href: '/projects' },
                    { label: project.name, href: `/projects/${project.id}` },
                ]}
            />
            <Tabs defaultValue="search">
                <TabsList>
                    <TabsTrigger value="search">Search {source}</TabsTrigger>
                    <TabsTrigger value="manual">Enter by hand</TabsTrigger>
                </TabsList>
                <TabsContent value="search" className="pt-4">
                    <Form action={`${path}/create`} method="get">
                        {({ processing }) => (
                            <InputGroup>
                                <InputGroupInput
                                    type="search"
                                    name="q"
                                    aria-label={`Search ${source}`}
                                    placeholder={
                                        source === 'Crossref' ? 'Title, author or DOI' : 'Keywords or award number'
                                    }
                                    defaultValue={q}
                                />
                                <InputGroupAddon align="inline-end">
                                    <InputGroupButton type="submit" variant="secondary" disabled={processing}>
                                        {processing ? 'Searching' : 'Search'}
                                    </InputGroupButton>
                                </InputGroupAddon>
                            </InputGroup>
                        )}
                    </Form>
                    {failed && (
                        <div className="mt-4">
                            <Notice
                                tone="warning"
                                title={`${source} didn't answer`}
                                message="Try again in a moment, or enter the details by hand."
                            />
                        </div>
                    )}
                    {q && !failed && results.length === 0 && (
                        <div className="mt-4">
                            <Nothing>{source} has nothing that matches. Try fewer words, or enter it by hand.</Nothing>
                        </div>
                    )}
                    <ItemGroup className="mt-2">
                        {results.map((work) => (
                            <Work key={work.key} work={work}>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    aria-label={`${work.added ? 'Added' : 'Add'} ${work.title}`}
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
                            </Work>
                        ))}
                    </ItemGroup>
                </TabsContent>
                <TabsContent value="manual" className="pt-4">
                    <Form action={path} method="post">
                        {({ processing }) => (
                            <FieldGroup className="gap-5">
                                <DynamicFields prefix="values" fields={fields} />
                                <Button type="submit" className="self-start" disabled={processing}>
                                    {title}
                                </Button>
                            </FieldGroup>
                        )}
                    </Form>
                </TabsContent>
            </Tabs>
        </div>
    );
}
