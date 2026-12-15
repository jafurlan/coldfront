// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import {
    Button,
    Field,
    FormDialog,
    Input,
    Nothing,
    PageHeader,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    type FieldDefinition,
} from '@coldfront/ui';

export interface Resource {
    id: number;
    name: string;
    description: string | null;
    available: boolean;
    fields: FieldDefinition[];
}

export function ResourceFields({ resource }: { resource?: Resource }) {
    return (
        <>
            <Field name="name" label="Name" required>
                {(control) => <Input {...control} defaultValue={resource?.name} />}
            </Field>
            <Field name="description" label="Description" help="One line, for people who choose a resource.">
                {(control) => <Input {...control} defaultValue={resource?.description ?? ''} />}
            </Field>
        </>
    );
}

export default function Catalog({ resources }: { resources: Resource[] }) {
    return (
        <>
            <PageHeader
                title="Catalog"
                context="Resources that you hand out yourself, such as licenses and lab equipment. Each one asks its own questions."
            >
                <FormDialog
                    trigger={<Button>New resource</Button>}
                    title="New resource"
                    description="Next, you add its questions and open it for requests."
                    submit="Add resource"
                    action="/catalog"
                    method="post"
                >
                    <ResourceFields />
                </FormDialog>
            </PageHeader>
            {resources.length === 0 ? (
                <Nothing>The catalog is empty. Add a resource that no plugin provides.</Nothing>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Asks for</TableHead>
                            <TableHead>Requests</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {resources.map((resource) => (
                            <TableRow key={resource.id}>
                                <TableCell className="whitespace-normal">
                                    <Link
                                        href={`/catalog/${resource.id}/edit`}
                                        className="text-primary font-medium hover:underline"
                                    >
                                        {resource.name}
                                    </Link>
                                    <p className="text-muted-foreground">{resource.description}</p>
                                </TableCell>
                                <TableCell className="whitespace-normal">
                                    {resource.fields.map((field) => field.label).join(', ') || 'Nothing extra'}
                                </TableCell>
                                <TableCell>{resource.available ? 'Open' : 'Closed'}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </>
    );
}
