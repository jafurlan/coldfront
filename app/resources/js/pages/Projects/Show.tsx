// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, router } from '@inertiajs/react';
import { formatDay } from '@/lib/dates';
import type { AllocationRow, Discussion, Entry, Group, Slots, User } from '@/types';
import AllocationTable from '@/ui/allocation-table';
import Columns from '@/ui/columns';
import Comments from '@/ui/comments';
import ConfirmButton from '@/ui/confirm-button';
import Entries from '@/ui/entries';
import Field from '@/ui/field';
import FormDialog from '@/ui/form-dialog';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import PluginSlot from '@/ui/plugin-slot';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import Tags from '@/ui/tags';

interface Props {
    project: {
        id: number;
        name: string;
        description: string | null;
        owner: User;
        members: User[];
        group: Group | null;
    };
    allocations: AllocationRow[];
    details: Entry[];
    slots: Slots;
    canUpdate: boolean;
    /** The tenant and everything above it, or an empty string. */
    tenant: string;
    discussion: Discussion;
    invitations: { id: number; email: string; expires_at: string }[];
}

export default function Show({
    project,
    allocations,
    details,
    slots,
    canUpdate,
    tenant,
    discussion,
    invitations,
}: Props) {
    const about = [...(project.group ? [{ label: 'Unix group', value: project.group.name }] : []), ...details];

    return (
        <>
            <PageHeader
                title={project.name}
                trail={[{ label: 'Projects', href: '/projects' }]}
                context={
                    <div className="grid gap-2">
                        <p>
                            Owned by {project.owner.name}
                            {tenant && ` in ${tenant}`}
                        </p>
                        <Tags discussion={discussion} />
                    </div>
                }
            >
                {canUpdate && (
                    <Button variant="outline" asChild>
                        <Link href={`/projects/${project.id}/edit`}>Edit project</Link>
                    </Button>
                )}
                <Button asChild>
                    <Link href={`/allocations/create?project=${project.id}`}>Request allocation</Link>
                </Button>
            </PageHeader>
            <PluginSlot components={slots.alerts} />
            <Panel title="Allocations">
                <AllocationTable
                    allocations={allocations}
                    empty="This project has no allocations. Request one to get storage or compute time."
                />
            </Panel>
            <Columns
                aside={
                    <>
                        <Members project={project} canUpdate={canUpdate} invitations={invitations} />
                        <PluginSlot components={slots.aside} />
                    </>
                }
            >
                {(project.description || about.length > 0) && (
                    <Panel title="About">
                        {project.description && (
                            <p className="mb-5 max-w-prose whitespace-pre-line">{project.description}</p>
                        )}
                        <Entries entries={about} />
                    </Panel>
                )}
                <PluginSlot components={slots.main} />
                <Comments discussion={discussion} />
            </Columns>
        </>
    );
}

function Members({ project, canUpdate, invitations }: Pick<Props, 'project' | 'canUpdate' | 'invitations'>) {
    return (
        <Panel
            title="Members"
            action={
                canUpdate && (
                    <FormDialog
                        trigger={
                            <Button size="sm" variant="outline">
                                Add
                            </Button>
                        }
                        title="Add member"
                        description="They can see the project and request allocations for it."
                        action={`/projects/${project.id}/members`}
                        method="post"
                    >
                        <Field
                            name="email"
                            label="Email"
                            help="Someone without an account gets an invitation that lasts 14 days."
                            required
                        >
                            {(control) => <Input {...control} type="email" />}
                        </Field>
                    </FormDialog>
                )
            }
        >
            <ul className="grid gap-2">
                <li className="flex min-h-7 items-center justify-between gap-2">
                    {project.owner.name} <span className="text-muted-foreground">Owner</span>
                </li>
                {project.members.map((member) => (
                    <li key={member.id} className="flex min-h-7 items-center justify-between gap-2">
                        {member.name}
                        {canUpdate && (
                            <ConfirmButton
                                size="xs"
                                variant="ghost"
                                label="Remove"
                                question={`Remove ${member.name}?`}
                                consequence={`They lose access to ${project.name} and to its allocations.`}
                                onConfirm={() =>
                                    router.delete(`/projects/${project.id}/members/${member.id}`, {
                                        preserveScroll: true,
                                    })
                                }
                            />
                        )}
                    </li>
                ))}
                {invitations.map((invitation) => (
                    <li key={`invitation-${invitation.id}`} className="flex items-center justify-between gap-2">
                        <span className="min-w-0">
                            <span className="block truncate" title={invitation.email}>
                                {invitation.email}
                            </span>
                            <span className="text-muted-foreground text-xs">
                                {new Date(invitation.expires_at) > new Date()
                                    ? `Invited until ${formatDay(invitation.expires_at)}`
                                    : 'Invitation ran out. Add the address again to send a new one.'}
                            </span>
                        </span>
                        <ConfirmButton
                            size="xs"
                            variant="ghost"
                            label="Withdraw"
                            question={`Withdraw the invitation to ${invitation.email}?`}
                            consequence="The link in their email stops working. You can invite them again."
                            onConfirm={() => router.delete(`/invitations/${invitation.id}`, { preserveScroll: true })}
                        />
                    </li>
                ))}
            </ul>
        </Panel>
    );
}
