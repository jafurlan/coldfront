// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import type { Group } from '@/types';
import Field from '@/ui/field';
import FormDialog from '@/ui/form-dialog';
import Nothing from '@/ui/nothing';
import PageHeader from '@/ui/page-header';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';

export default function Index({ groups }: { groups: (Group & { people: number })[] }) {
    return (
        <>
            <PageHeader
                title="Groups"
                context="Unix groups. Give one to a project, and everyone in the project belongs to it."
            >
                <FormDialog
                    trigger={<Button>New group</Button>}
                    title="New group"
                    submit="Add group"
                    action="/groups"
                    method="post"
                >
                    <Field name="name" label="Name" help="As it appears on Linux systems, such as icelab." required>
                        {(control) => (
                            <Input {...control} autoCapitalize="none" spellCheck={false} className="font-mono" />
                        )}
                    </Field>
                    <Field name="description" label="Description">
                        {(control) => <Input {...control} />}
                    </Field>
                </FormDialog>
            </PageHeader>
            {groups.length === 0 ? (
                <Nothing>There are no groups. Add one to share files between the people of a project.</Nothing>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead className="text-right">People</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {groups.map((group) => (
                            <TableRow key={group.id}>
                                <TableCell>
                                    <Link
                                        href={`/groups/${group.id}`}
                                        className="text-primary font-mono hover:underline"
                                    >
                                        {group.name}
                                    </Link>
                                </TableCell>
                                <TableCell className="whitespace-normal">{group.description}</TableCell>
                                <TableCell className="text-right tabular-nums">{group.people}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </>
    );
}
