// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link, router } from '@inertiajs/react';
import type { AllocationRow, Entry, Slots, User } from '@/types';
import AllocationTable from '@/ui/allocation-table';
import ConfirmButton from '@/ui/confirm-button';
import Entries from '@/ui/entries';
import Field from '@/ui/field';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import PluginSlot from '@/ui/plugin-slot';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';

interface Props {
    project: { id: number; name: string; description: string | null; owner: User; members: User[] };
    allocations: AllocationRow[];
    details: Entry[];
    slots: Slots;
    canUpdate: boolean;
}

export default function Show({ project, allocations, details, slots, canUpdate }: Props) {
    return (
        <>
            <PageHeader title={project.name} context={`Owned by ${project.owner.name}`}>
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
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
                <div className="min-w-0">
                    {(project.description || details.length > 0) && (
                        <Panel title="Details">
                            {project.description && <p className="mb-3 whitespace-pre-line">{project.description}</p>}
                            <Entries entries={details} />
                        </Panel>
                    )}
                    <Panel title="Allocations" flush>
                        <AllocationTable allocations={allocations} empty="This project has no allocations." />
                    </Panel>
                    <PluginSlot components={slots.main} />
                </div>
                <div className="min-w-0">
                    <PluginSlot components={slots.aside} />
                    <Members project={project} canUpdate={canUpdate} />
                </div>
            </div>
        </>
    );
}

function Members({ project, canUpdate }: Pick<Props, 'project' | 'canUpdate'>) {
    return (
        <Panel title="Members">
            {project.members.length === 0 ? (
                <p className="text-muted-foreground">Only the owner is in this project.</p>
            ) : (
                <ul className="grid gap-1">
                    {project.members.map((member) => (
                        <li key={member.id} className="flex min-h-8 items-center justify-between gap-2">
                            {member.name}
                            {canUpdate && (
                                <ConfirmButton
                                    size="sm"
                                    label="Remove"
                                    confirm="Confirm removal"
                                    onConfirm={() =>
                                        router.delete(`/projects/${project.id}/members/${member.id}`, {
                                            preserveScroll: true,
                                        })
                                    }
                                />
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {canUpdate && (
                <Form
                    action={`/projects/${project.id}/members`}
                    method="post"
                    options={{ preserveScroll: true }}
                    resetOnSuccess
                    className="mt-4 grid gap-2"
                >
                    {({ processing }) => (
                        <>
                            <Field name="email" label="Add by email" required>
                                {(control) => <Input {...control} type="email" />}
                            </Field>
                            <Button type="submit" variant="outline" disabled={processing}>
                                Add member
                            </Button>
                        </>
                    )}
                </Form>
            )}
        </Panel>
    );
}
