// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link, router, usePage } from '@inertiajs/react';
import { formatDay } from '@/lib/dates';
import type { Group, SharedProps, User } from '@/types';
import Columns from '@/ui/columns';
import ConfirmButton from '@/ui/confirm-button';
import Notice from '@/ui/notice';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import StatusBadge from '@/ui/status-badge';
import UserFields from '@/ui/user-fields';

interface Props {
    person: User;
    projects: { id: number; name: string; owner_id: number; group: Group | null }[];
    /** The groups that the person is in themselves, apart from those of their projects. */
    groups: Group[];
}

export default function Edit({ person, projects, groups }: Props) {
    const { user } = usePage<SharedProps>().props;
    const deactivation = `/users/${person.id}/deactivation`;

    return (
        <>
            <PageHeader
                title={person.name}
                trail={[{ label: 'Users', href: '/users' }]}
                status={person.deactivated_at && <StatusBadge status="deactivated" />}
            >
                {!person.deactivated_at && <PasswordLink person={person} />}
                {!person.deactivated_at && person.id !== user?.id && (
                    <ConfirmButton
                        label="Deactivate"
                        question={`Deactivate ${person.name}?`}
                        consequence="They are logged out and lose access to everything their projects use. Their projects and requests stay, and you can activate them again."
                        onConfirm={() => router.post(deactivation, {}, { preserveScroll: true })}
                    />
                )}
                {person.deactivated_at && (
                    <Button variant="outline" onClick={() => router.delete(deactivation, { preserveScroll: true })}>
                        Activate again
                    </Button>
                )}
            </PageHeader>
            {person.deactivated_at && (
                <Notice
                    title={`Deactivated on ${formatDay(person.deactivated_at)}`}
                    message="They can't log in, and the systems that their projects use no longer list them."
                />
            )}
            <Columns aside={<Belongs person={person} projects={projects} groups={groups} />}>
                <Form
                    action={`/users/${person.id}`}
                    method="put"
                    options={{ preserveScroll: true }}
                    className="grid max-w-xl gap-5"
                >
                    {({ processing, recentlySuccessful }) => (
                        <>
                            <UserFields user={person} />
                            <div className="flex items-center gap-3">
                                <Button type="submit" disabled={processing}>
                                    Save user
                                </Button>
                                {recentlySuccessful && (
                                    <p role="status" className="text-muted-foreground">
                                        Saved.
                                    </p>
                                )}
                            </div>
                        </>
                    )}
                </Form>
            </Columns>
        </>
    );
}

function PasswordLink({ person }: Pick<Props, 'person'>) {
    return (
        <Form action={`/users/${person.id}/password-link`} method="post" options={{ preserveScroll: true }}>
            {({ processing, recentlySuccessful }) => (
                <Button type="submit" variant="outline" disabled={processing}>
                    <span aria-live="polite">{recentlySuccessful ? 'Link sent' : 'Email a password link'}</span>
                </Button>
            )}
        </Form>
    );
}

function Belongs({ person, projects, groups }: Props) {
    return (
        <>
            <Panel title="Projects">
                {projects.length === 0 && <p className="text-muted-foreground">They are in no project.</p>}
                <ul className="grid gap-2">
                    {projects.map((project) => (
                        <li key={project.id} className="flex items-baseline justify-between gap-2">
                            <Link href={`/projects/${project.id}`} className="text-primary hover:underline">
                                {project.name}
                            </Link>
                            {project.owner_id === person.id && <span className="text-muted-foreground">Owner</span>}
                        </li>
                    ))}
                </ul>
            </Panel>
            <Panel title="Groups">
                {groups.length === 0 && projects.every((project) => !project.group) && (
                    <p className="text-muted-foreground">They are in no group.</p>
                )}
                <ul className="grid gap-2">
                    {groups.map((group) => (
                        <li key={group.id}>
                            <GroupLink group={group} />
                        </li>
                    ))}
                    {projects.map(
                        (project) =>
                            project.group && (
                                <li key={`project-${project.id}`}>
                                    <GroupLink group={project.group} />
                                    <span className="text-muted-foreground block text-xs">Through {project.name}</span>
                                </li>
                            ),
                    )}
                </ul>
            </Panel>
        </>
    );
}

function GroupLink({ group }: { group: Group }) {
    return (
        <Link href={`/groups/${group.id}`} className="text-primary font-mono hover:underline">
            {group.name}
        </Link>
    );
}
