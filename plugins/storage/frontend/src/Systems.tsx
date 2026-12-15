// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { router } from '@inertiajs/react';
import {
    Button,
    ConfirmButton,
    Field,
    FormDialog,
    Input,
    Meter,
    Nothing,
    PageHeader,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@coldfront/ui';

export interface System {
    id: number;
    name: string;
    root_path: string;
    promised: string;
    capacity: string;
    /** Not rounded, unlike capacity. */
    exact_capacity: string;
    percent: number;
}

export default function Systems({ systems, canManage }: { systems: System[]; canManage: boolean }) {
    return (
        <>
            <PageHeader title="Storage systems" context="Space promised to approved and active allocations.">
                {canManage && (
                    <FormDialog
                        trigger={<Button>New storage system</Button>}
                        title="New storage system"
                        submit="Add storage system"
                        action="/storage-systems"
                        method="post"
                    >
                        <SystemFields />
                    </FormDialog>
                )}
            </PageHeader>
            {systems.length === 0 ? (
                <Nothing>No storage system has been added to ColdFront.</Nothing>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Path</TableHead>
                            <TableHead>Promised</TableHead>
                            {canManage && (
                                <TableHead>
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            )}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {systems.map((system) => (
                            <TableRow key={system.id}>
                                <TableCell className="font-medium">{system.name}</TableCell>
                                <TableCell className="font-mono">{system.root_path}</TableCell>
                                <TableCell className="w-2/5 min-w-48">
                                    <p className="mb-1 tabular-nums">
                                        {system.promised} of {system.capacity}
                                    </p>
                                    <Meter label={`Space promised on ${system.name}`} percent={system.percent} />
                                </TableCell>
                                {canManage && (
                                    <TableCell className="text-right">
                                        <Actions system={system} />
                                    </TableCell>
                                )}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </>
    );
}

function Actions({ system }: { system: System }) {
    return (
        <>
            <FormDialog
                trigger={
                    <Button size="sm" variant="ghost" aria-label={`Edit ${system.name}`}>
                        Edit
                    </Button>
                }
                title={`Edit ${system.name}`}
                submit="Save storage system"
                action={`/storage-systems/${system.id}`}
                method="put"
            >
                <SystemFields system={system} />
            </FormDialog>
            <ConfirmButton
                size="sm"
                variant="ghost"
                label="Delete"
                question={`Delete ${system.name}?`}
                consequence="No one can request it any more. This only works when it has never had an allocation."
                onConfirm={() => router.delete(`/storage-systems/${system.id}`, { preserveScroll: true })}
            />
        </>
    );
}

function SystemFields({ system }: { system?: System }) {
    return (
        <>
            <Field name="name" label="Name" required>
                {(control) => <Input {...control} defaultValue={system?.name} />}
            </Field>
            <Field name="root_path" label="Path" help="Each allocation gets a folder in here." required>
                {(control) => (
                    <Input
                        {...control}
                        className="font-mono"
                        placeholder="/projects"
                        defaultValue={system?.root_path}
                    />
                )}
            </Field>
            <Field name="capacity" label="Capacity" help="A size, such as 500 GB or 10 TB." required>
                {(control) => <Input {...control} defaultValue={system?.exact_capacity} />}
            </Field>
        </>
    );
}
