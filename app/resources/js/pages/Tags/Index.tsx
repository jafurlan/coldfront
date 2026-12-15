// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, router } from '@inertiajs/react';
import { sentence } from '@/lib/utils';
import type { Tag } from '@/types';
import ConfirmButton from '@/ui/confirm-button';
import Field from '@/ui/field';
import NativeSelect from '@/ui/native-select';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { TagLabel } from '@/ui/tags';

export default function Index({ tags, colors }: { tags: Tag[]; colors: string[] }) {
    return (
        <>
            <PageHeader
                title="Tags"
                context="Labels for projects, allocations and invoices. Project owners choose from this list."
            />
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
                <Panel flush>
                    {tags.length === 0 ? (
                        <p className="text-muted-foreground px-4 py-6 text-center">There are no tags.</p>
                    ) : (
                        <ul className="divide-y">
                            {tags.map((tag) => (
                                <li key={tag.id} className="flex items-center justify-between gap-4 px-4 py-2">
                                    <TagLabel tag={tag} />
                                    <ConfirmButton
                                        size="sm"
                                        label="Delete"
                                        confirm="Confirm delete"
                                        onConfirm={() => router.delete(`/tags/${tag.id}`)}
                                    />
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>
                <Panel title="New tag">
                    <Form action="/tags" method="post" resetOnSuccess className="grid gap-4">
                        {({ processing }) => (
                            <>
                                <Field name="name" label="Name" required>
                                    {(control) => <Input {...control} />}
                                </Field>
                                <Field name="color" label="Color" required>
                                    {(control) => (
                                        <NativeSelect
                                            {...control}
                                            options={colors.map((color) => ({ value: color, label: sentence(color) }))}
                                        />
                                    )}
                                </Field>
                                <Button type="submit" disabled={processing}>
                                    Add tag
                                </Button>
                            </>
                        )}
                    </Form>
                </Panel>
            </div>
        </>
    );
}
