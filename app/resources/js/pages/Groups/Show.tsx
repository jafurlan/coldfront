// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, router } from '@inertiajs/react';
import type { Group, User } from '@/types';
import Columns from '@/ui/columns';
import ConfirmButton from '@/ui/confirm-button';
import Field from '@/ui/field';
import FormDialog from '@/ui/form-dialog';
import Nothing from '@/ui/nothing';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';
import StatusBadge from '@/ui/status-badge';

interface Props {
    group: Group & { projects: { id: number; name: string }[] };
    /** Direct is false for people who are here only through projects. */
    people: (User & { direct: boolean; projects: string[] })[];
}

export default function Show({ group, people }: Props) {
    return (
        <>
            <PageHeader title={group.name} trail={[{ label: 'Groups', href: '/groups' }]} context={group.description}>
                <ConfirmButton
                    label="Delete group"
                    question={`Delete ${group.name}?`}
                    consequence="You can't undo this. The people in it keep their accounts."
                    onConfirm={() => router.delete(`/groups/${group.id}`)}
                />
            </PageHeader>
            <Columns
                aside={
                    <Panel title="Projects">
                        {group.projects.length === 0 && (
                            <p className="text-muted-foreground">
                                No project has this group. Choose it when you edit a project.
                            </p>
                        )}
                        <ul className="grid gap-2">
                            {group.projects.map((project) => (
                                <li key={project.id}>
                                    <Link href={`/projects/${project.id}`} className="text-primary hover:underline">
                                        {project.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </Panel>
                }
            >
                <Panel
                    title="People"
                    action={
                        <FormDialog
                            trigger={
                                <Button size="sm" variant="outline">
                                    Add person
                                </Button>
                            }
                            title="Add person"
                            description={`They join ${group.name} without joining a project.`}
                            action={`/groups/${group.id}/users`}
                            method="post"
                        >
                            <Field name="login" label="Username or email" required>
                                {(control) => <Input {...control} autoCapitalize="none" spellCheck={false} />}
                            </Field>
                        </FormDialog>
                    }
                >
                    {people.length === 0 ? (
                        <Nothing>No one is in this group. Add a person, or give the group to a project.</Nothing>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Name</TableHead>
                                    <TableHead>Username</TableHead>
                                    <TableHead>Member through</TableHead>
                                    <TableHead>
                                        <span className="sr-only">Actions</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {people.map((person) => (
                                    <TableRow key={person.id}>
                                        <TableCell>
                                            <span className="flex items-center gap-2">
                                                <Link
                                                    href={`/users/${person.id}/edit`}
                                                    className="text-primary hover:underline"
                                                >
                                                    {person.name}
                                                </Link>
                                                {person.deactivated_at && <StatusBadge status="deactivated" />}
                                            </span>
                                        </TableCell>
                                        <TableCell className="font-mono">{person.username}</TableCell>
                                        <TableCell className="whitespace-normal">
                                            {[...(person.direct ? ['Added directly'] : []), ...person.projects].join(
                                                ', ',
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {person.direct && (
                                                <ConfirmButton
                                                    size="sm"
                                                    variant="ghost"
                                                    label="Remove"
                                                    question={`Remove ${person.name}?`}
                                                    consequence={
                                                        person.projects.length > 0
                                                            ? `They stay in ${group.name} through their projects.`
                                                            : `They no longer belong to ${group.name}.`
                                                    }
                                                    onConfirm={() =>
                                                        router.delete(`/groups/${group.id}/users/${person.id}`, {
                                                            preserveScroll: true,
                                                        })
                                                    }
                                                />
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </Panel>
            </Columns>
        </>
    );
}
