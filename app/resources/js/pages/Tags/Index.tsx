// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { router } from '@inertiajs/react';
import { sentence } from '@/lib/utils';
import type { Tag } from '@/types';
import ConfirmButton from '@/ui/confirm-button';
import Field from '@/ui/field';
import FormDialog from '@/ui/form-dialog';
import NativeSelect from '@/ui/native-select';
import Nothing from '@/ui/nothing';
import PageHeader from '@/ui/page-header';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';
import { TagLabel } from '@/ui/tags';

export default function Index({ tags, colors }: { tags: Tag[]; colors: string[] }) {
    return (
        <>
            <PageHeader
                title="Tags"
                context="Labels for projects, allocations and invoices. Project owners choose from this list."
            >
                <FormDialog
                    trigger={<Button>New tag</Button>}
                    title="New tag"
                    submit="Add tag"
                    action="/tags"
                    method="post"
                >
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
                </FormDialog>
            </PageHeader>
            {tags.length === 0 ? (
                <Nothing>There are no tags. Add one so that people can label their projects.</Nothing>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Tag</TableHead>
                            <TableHead>
                                <span className="sr-only">Actions</span>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {tags.map((tag) => (
                            <TableRow key={tag.id}>
                                <TableCell>
                                    <TagLabel tag={tag} />
                                </TableCell>
                                <TableCell className="text-right">
                                    <ConfirmButton
                                        size="sm"
                                        variant="ghost"
                                        label="Delete"
                                        question={`Delete the tag “${tag.name}”?`}
                                        consequence="It comes off every record that has it."
                                        onConfirm={() => router.delete(`/tags/${tag.id}`)}
                                    />
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </>
    );
}
