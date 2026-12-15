// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link } from '@inertiajs/react';
import type { AllocationRow, FieldDefinition, FieldValues } from '@/types';
import DynamicFields from '@/ui/dynamic-fields';
import Field from '@/ui/field';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Textarea } from '@/ui/shadcn/textarea';

interface Props {
    allocation: AllocationRow;
    /** True when the user came here to move the end date. */
    renew: boolean;
    endsOn: string | null;
    fields: FieldDefinition[];
    values: FieldValues;
}

export default function Create({ allocation, renew, endsOn, fields, values }: Props) {
    return (
        <>
            <PageHeader
                title={renew ? `Renew ${allocation.resource}` : `Request a change to ${allocation.resource}`}
                context={
                    <>
                        For{' '}
                        <Link href={`/allocations/${allocation.id}`} className="text-primary hover:underline">
                            {allocation.project}
                        </Link>
                        . The allocation stays as it is until an administrator approves.
                    </>
                }
            />
            <Panel className="max-w-2xl">
                <Form
                    action={`/allocations/${allocation.id}/change-requests`}
                    method="post"
                    className="grid gap-4 py-1"
                >
                    {({ processing }) => (
                        <>
                            <DynamicFields prefix="extension" fields={fields} values={values} />
                            <Field name="ends_on" label="End date" help="Leave empty for no end date.">
                                {(control) => <Input {...control} type="date" defaultValue={endsOn ?? ''} />}
                            </Field>
                            <Field name="reason" label="Reason" required>
                                {(control) => <Textarea {...control} />}
                            </Field>
                            <Button type="submit" className="justify-self-start" disabled={processing}>
                                Send request
                            </Button>
                        </>
                    )}
                </Form>
            </Panel>
        </>
    );
}
