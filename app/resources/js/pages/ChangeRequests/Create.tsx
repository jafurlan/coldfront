// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, useForm } from '@inertiajs/react';
import type { AllocationRow, FieldDefinition, FieldValues } from '@/types';
import DynamicFields from '@/ui/dynamic-fields';
import Field from '@/ui/field';
import Notice from '@/ui/notice';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Textarea } from '@/ui/shadcn/textarea';

interface Props {
    allocation: AllocationRow;
    fields: FieldDefinition[];
    values: FieldValues;
    errors: Record<string, string>;
}

export default function Create({ allocation, fields, values, errors }: Props) {
    const form = useForm({ ends_on: allocation.ends_on ?? '', extension: values, reason: '' });
    form.transform((data) => ({ ...data, ends_on: data.ends_on || null }));

    return (
        <>
            <PageHeader
                title={`Request a change to ${allocation.resource}`}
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
            {errors.change && <Notice tone="danger" title={errors.change} />}
            <Panel className="max-w-2xl">
                <form
                    className="grid gap-4 py-1"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.post(`/allocations/${allocation.id}/change-requests`);
                    }}
                >
                    <DynamicFields
                        prefix="extension"
                        fields={fields}
                        values={form.data.extension}
                        errors={form.errors}
                        onChange={(next) => form.setData('extension', next)}
                    />
                    <Field
                        id="ends_on"
                        label="End date"
                        help="Leave empty for no end date."
                        error={form.errors.ends_on}
                    >
                        <Input
                            id="ends_on"
                            type="date"
                            value={form.data.ends_on}
                            onChange={(event) => form.setData('ends_on', event.target.value)}
                        />
                    </Field>
                    <Field id="reason" label="Reason" error={form.errors.reason} required>
                        <Textarea
                            id="reason"
                            value={form.data.reason}
                            aria-invalid={form.errors.reason !== undefined}
                            onChange={(event) => form.setData('reason', event.target.value)}
                        />
                    </Field>
                    <Button type="submit" className="justify-self-start" disabled={form.processing}>
                        Send request
                    </Button>
                </form>
            </Panel>
        </>
    );
}
