// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, router } from '@inertiajs/react';
import {
    Button,
    CheckField,
    ConfirmButton,
    Field,
    fieldType,
    Input,
    NewField,
    Nothing,
    PageHeader,
    Panel,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@coldfront/ui';
import { ResourceFields, type Resource } from './Catalog';

export default function Edit({ resource }: { resource: Resource }) {
    return (
        <>
            <PageHeader title={resource.name} trail={[{ label: 'Catalog', href: '/catalog' }]}>
                <ConfirmButton
                    label="Delete resource"
                    question={`Delete ${resource.name}?`}
                    consequence="This only works when it has never had an allocation. To stop new requests, close it instead."
                    onConfirm={() => router.delete(`/catalog/${resource.id}`)}
                />
            </PageHeader>
            <Form
                action={`/catalog/${resource.id}`}
                method="put"
                options={{ preserveScroll: true }}
                className="mb-12 grid max-w-xl gap-5"
            >
                {({ processing, recentlySuccessful }) => (
                    <>
                        <ResourceFields resource={resource} />
                        <CheckField name="available" label="Open for requests" defaultChecked={resource.available} />
                        <div className="flex items-center gap-3">
                            <Button type="submit" disabled={processing}>
                                Save resource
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
            <Panel
                title="Questions on the request form"
                action={
                    <NewField title="New field" variant="outline" action={`/catalog/${resource.id}/fields`}>
                        <Field name="help" label="Help" help="A hint like this one, under the field.">
                            {(control) => <Input {...control} />}
                        </Field>
                    </NewField>
                }
            >
                {resource.fields.length === 0 ? (
                    <Nothing>
                        People only give a justification and an end date. Add a field to ask for something else, such as
                        a number of seats.
                    </Nothing>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Label</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Required</TableHead>
                                <TableHead>
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {resource.fields.map((field) => (
                                <TableRow key={field.name}>
                                    <TableCell className="whitespace-normal">
                                        {field.label}{' '}
                                        <span className="text-muted-foreground ml-1 font-mono text-xs">
                                            {field.name}
                                        </span>
                                        {field.help && <p className="text-muted-foreground">{field.help}</p>}
                                    </TableCell>
                                    <TableCell>{fieldType(field.type)}</TableCell>
                                    <TableCell>{field.required ? 'Yes' : 'No'}</TableCell>
                                    <TableCell className="text-right">
                                        <ConfirmButton
                                            size="sm"
                                            variant="ghost"
                                            label="Delete"
                                            question={`Delete “${field.label}”?`}
                                            consequence="Forms and pages stop showing it. The answers that people gave are kept but hidden."
                                            onConfirm={() =>
                                                router.delete(`/catalog/${resource.id}/fields/${field.name}`, {
                                                    preserveScroll: true,
                                                })
                                            }
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </Panel>
        </>
    );
}
